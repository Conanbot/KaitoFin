import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import { payments, subscriptions } from '@/src/db/schema.ts';
import {
  activateOrExtendProSubscriptionTx,
  getOrCreateProfile,
  getPublicPricingConfig,
} from '@/src/db/service.ts';
import { verifyBearerDetailed, type BearerAuthResult } from '@/src/lib/auth-server.ts';
import {
  fetchMidtransTransactionStatus,
  getMidtransConfig,
  isMidtransConfigured,
  normalizeMidtransStatus,
  requestMidtransSnapToken,
  verifyMidtransSignature,
  type MidtransPaymentStatus,
} from '@/src/lib/midtrans.ts';

const snapRequestSchema = z
  .object({
    plan: z.enum(['pro_monthly', 'pro_yearly']),
    idempotencyKey: z.string().min(6).max(120).optional(),
    forceNew: z.boolean().optional(),
  })
  .strict();

const webhookSchema = z.object({
  order_id: z.string().min(1).max(120),
  status_code: z.string().min(1).max(16),
  gross_amount: z.string().min(1).max(32),
  signature_key: z.string().min(1).max(256),
  transaction_status: z.string().min(1).max(40),
  fraud_status: z.string().max(40).nullable().optional(),
  transaction_id: z.string().max(120).nullable().optional(),
  payment_type: z.string().max(60).nullable().optional(),
});

export interface StoredPayment {
  id: string;
  userId: string;
  orderId: string;
  plan: 'pro_monthly' | 'pro_yearly';
  grossAmount: number;
  currency: string;
  status: MidtransPaymentStatus;
  provider: string;
  snapToken: string | null;
  midtransTransactionId: string | null;
  paymentType: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface MidtransRouteDeps {
  verifyAuth: (req: Request) => Promise<BearerAuthResult>;
  getProfile: (
    uid: string,
    email: string,
    name?: string,
    emailVerified?: boolean
  ) => Promise<{ id: string; email: string; displayName: string }>;
  getPricingConfig: typeof getPublicPricingConfig;
  isConfigured: () => boolean;
  getConfig: typeof getMidtransConfig;
  createSnapToken: typeof requestMidtransSnapToken;
  fetchTransactionStatus?: typeof fetchMidtransTransactionStatus;
  findPaymentByIdempotency: (userId: string, key: string) => Promise<StoredPayment | null>;
  findRecentPendingPayment: (userId: string, plan: 'pro_monthly' | 'pro_yearly') => Promise<StoredPayment | null>;
  findPaymentByOrderId: (orderId: string) => Promise<StoredPayment | null>;
  listUserPayments: (userId: string) => Promise<StoredPayment[]>;
  getUserSubscription: (userId: string) => Promise<{
    plan: string;
    status: string;
    endsAt: string | null;
  } | null>;
  insertPendingPayment: (params: {
    userId: string;
    orderId: string;
    plan: 'pro_monthly' | 'pro_yearly';
    grossAmount: number;
    idempotencyKey?: string;
  }) => Promise<StoredPayment>;
  saveSnapToken: (paymentId: string, token: string) => Promise<void>;
  applyWebhookAtomic: (params: {
    payment: StoredPayment;
    nextStatus: MidtransPaymentStatus;
    transactionId: string | null;
    paymentType: string | null;
    fraudStatus: string | null;
    rawNotification: Record<string, unknown>;
  }) => Promise<void>;
}

function mapRow(r: typeof payments.$inferSelect): StoredPayment {
  return {
    id: r.id,
    userId: r.userId,
    orderId: r.orderId,
    plan: r.plan as 'pro_monthly' | 'pro_yearly',
    grossAmount: r.grossAmount,
    currency: r.currency,
    status: r.status as MidtransPaymentStatus,
    provider: r.provider,
    snapToken: r.snapToken,
    midtransTransactionId: r.midtransTransactionId,
    paymentType: r.paymentType,
    paidAt: r.paidAt ? r.paidAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  };
}

const defaultDeps: MidtransRouteDeps = {
  verifyAuth: (req) => verifyBearerDetailed(req),
  getProfile: (uid, email, name, emailVerified) =>
    getOrCreateProfile(uid, email, name, emailVerified),
  getPricingConfig: getPublicPricingConfig,
  isConfigured: isMidtransConfigured,
  getConfig: getMidtransConfig,
  createSnapToken: (params) => requestMidtransSnapToken(params),
  fetchTransactionStatus: (orderId, config) => fetchMidtransTransactionStatus(orderId, config),
  findPaymentByIdempotency: async (userId, key) => {
    const rows = await db
      .select()
      .from(payments)
      .where(and(eq(payments.userId, userId), eq(payments.idempotencyKey, key)))
      .limit(1);
    return rows[0] ? mapRow(rows[0]) : null;
  },
  findRecentPendingPayment: async (userId, plan) => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    const rows = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.userId, userId),
          eq(payments.plan, plan),
          eq(payments.status, 'pending'),
          gte(payments.createdAt, fiveMinAgo)
        )
      )
      .orderBy(desc(payments.createdAt))
      .limit(1);
    return rows[0] && rows[0].snapToken ? mapRow(rows[0]) : null;
  },
  findPaymentByOrderId: async (orderId) => {
    const rows = await db.select().from(payments).where(eq(payments.orderId, orderId)).limit(1);
    return rows[0] ? mapRow(rows[0]) : null;
  },
  listUserPayments: async (userId) => {
    const rows = await db
      .select()
      .from(payments)
      .where(eq(payments.userId, userId))
      .orderBy(desc(payments.createdAt))
      .limit(25);
    return rows.map(mapRow);
  },
  getUserSubscription: async (userId) => {
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .orderBy(desc(subscriptions.updatedAt))
      .limit(1);
    if (!rows[0]) return null;
    return {
      plan: rows[0].plan,
      status: rows[0].status,
      endsAt: rows[0].endsAt ? rows[0].endsAt.toISOString() : null,
    };
  },
  insertPendingPayment: async (params) => {
    const [row] = await db
      .insert(payments)
      .values({
        userId: params.userId,
        orderId: params.orderId,
        plan: params.plan,
        grossAmount: params.grossAmount,
        currency: 'IDR',
        status: 'pending',
        provider: 'midtrans',
        idempotencyKey: params.idempotencyKey ?? null,
      })
      .returning();
    return mapRow(row);
  },
  saveSnapToken: async (paymentId, token) => {
    await db
      .update(payments)
      .set({ snapToken: token, updatedAt: new Date() })
      .where(eq(payments.id, paymentId));
  },
  applyWebhookAtomic: async ({
    payment,
    nextStatus,
    transactionId,
    paymentType,
    fraudStatus,
    rawNotification,
  }) => {
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(payments)
        .set({
          status: nextStatus,
          midtransTransactionId: transactionId,
          paymentType,
          fraudStatus,
          rawNotification,
          paidAt: nextStatus === 'settlement' ? now : null,
          updatedAt: now,
        })
        .where(eq(payments.id, payment.id));

      if (nextStatus === 'settlement') {
        await activateOrExtendProSubscriptionTx(tx, {
          userId: payment.userId,
          plan: payment.plan,
          pricePaid: `${payment.grossAmount}.00`,
          paymentRef: payment.orderId,
          source: 'midtrans',
          auditEntityId: payment.id,
          auditAction: 'payment.midtrans_settlement',
        });
      }
    });
  },
};

function authFailure(authResult: Exclude<BearerAuthResult, { status: 'ok' }>) {
  return NextResponse.json(
    {
      error: {
        code: authResult.status === 'expired' ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED',
        message: 'Silakan masuk terlebih dahulu.',
      },
    },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function handleMidtransSnapPost(
  req: Request,
  deps: MidtransRouteDeps = defaultDeps
) {
  const authResult = await deps.verifyAuth(req);
  if (authResult.status !== 'ok') {
    return authFailure(authResult);
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = snapRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Paket pembayaran tidak valid.' } },
        { status: 422 }
      );
    }

    const pricing = await deps.getPricingConfig();
    if (!deps.isConfigured()) {
      return NextResponse.json(
        {
          error: {
            code: 'PAYMENT_NOT_CONFIGURED',
            message:
              'API key Midtrans belum terdeteksi di server (MIDTRANS_SERVER_KEY / NEXT_PUBLIC_MIDTRANS_CLIENT_KEY).',
          },
        },
        { status: 503 }
      );
    }
    if (!pricing.midtransEnabled) {
      return NextResponse.json(
        {
          error: {
            code: 'PAYMENT_NOT_READY',
            message:
              'Pembayaran Midtrans sedang dinonaktifkan di Pengaturan Admin (atau MIDTRANS_ENABLED=false).',
          },
        },
        { status: 503 }
      );
    }

    const cfg = deps.getConfig();
    const { decoded } = authResult;
    const profile = await deps.getProfile(
      decoded.uid,
      decoded.email || `${decoded.uid}@kaitofin.app`,
      decoded.name,
      Boolean(decoded.email_verified)
    );

    const { plan, idempotencyKey, forceNew } = parsed.data;
    const grossAmount = Math.round(
      plan === 'pro_yearly' ? pricing.planPrices.pro_yearly : pricing.planPrices.pro_monthly
    );

    const canReusePending = async (candidate: StoredPayment | null): Promise<boolean> => {
      if (!candidate || !candidate.snapToken || candidate.status !== 'pending') return false;
      if (candidate.grossAmount !== grossAmount) return false;
      if (!deps.fetchTransactionStatus) return true;
      try {
        const remote = await deps.fetchTransactionStatus(candidate.orderId, cfg);
        if (!remote) return true; // 404 = customer has not selected a channel inside Snap yet
        const normalized = normalizeMidtransStatus(remote.transaction_status, remote.fraud_status);
        if (normalized === 'pending') return true;
        // Sync terminal remote status so stale/expired QRIS tokens are never handed back
        await deps.applyWebhookAtomic({
          payment: candidate,
          nextStatus: normalized,
          transactionId: remote.transaction_id ?? null,
          paymentType: remote.payment_type ?? null,
          fraudStatus: remote.fraud_status ?? null,
          rawNotification: { source: 'snap_reuse_guard', ...remote },
        });
        return false;
      } catch {
        return true;
      }
    };

    if (!forceNew && idempotencyKey) {
      const existingByKey = await deps.findPaymentByIdempotency(profile.id, idempotencyKey);
      if (existingByKey && (await canReusePending(existingByKey))) {
        return NextResponse.json(
          {
            data: {
              orderId: existingByKey.orderId,
              snapToken: existingByKey.snapToken,
              grossAmount: existingByKey.grossAmount,
              currency: 'IDR',
              clientKey: cfg.clientKey,
              snapJsUrl: cfg.snapJsUrl,
              reused: true,
            },
          },
          { status: 200, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    if (!forceNew) {
      const recentPending = await deps.findRecentPendingPayment(profile.id, plan);
      if (recentPending && (await canReusePending(recentPending))) {
        return NextResponse.json(
          {
            data: {
              orderId: recentPending.orderId,
              snapToken: recentPending.snapToken,
              grossAmount: recentPending.grossAmount,
              currency: 'IDR',
              clientKey: cfg.clientKey,
              snapJsUrl: cfg.snapJsUrl,
              reused: true,
            },
          },
          { status: 200, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    const orderId = `KF-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const payment = await deps.insertPendingPayment({
      userId: profile.id,
      orderId,
      plan,
      grossAmount,
      idempotencyKey,
    });

    const snap = await deps.createSnapToken({
      orderId,
      grossAmount,
      plan,
      customerEmail: profile.email,
      customerName: profile.displayName,
      config: cfg,
    });

    await deps.saveSnapToken(payment.id, snap.token);

    return NextResponse.json(
      {
        data: {
          orderId,
          snapToken: snap.token,
          grossAmount,
          currency: 'IDR',
          clientKey: cfg.clientKey,
          snapJsUrl: cfg.snapJsUrl,
          reused: false,
        },
      },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Midtrans Snap error:', error);
    const errObj = error as { code?: string; message?: string; cause?: { code?: string; message?: string } };
    const errMsg = String(errObj?.message || '');
    const causeMsg = String(errObj?.cause?.message || '');
    const errCode = String(errObj?.code || errObj?.cause?.code || '');

    if (
      errCode === '42P01' ||
      errMsg.includes('relation "payments" does not exist') ||
      causeMsg.includes('relation "payments" does not exist')
    ) {
      return NextResponse.json(
        {
          error: {
            code: 'SCHEMA_MISSING',
            message:
              'Tabel pembayaran (payments) belum tersedia di database. Jalankan migrasi database (npx drizzle-kit push).',
          },
        },
        { status: 503 }
      );
    }

    if (errMsg.startsWith('MIDTRANS_SNAP_ERROR:')) {
      const detail = errMsg.slice('MIDTRANS_SNAP_ERROR:'.length).trim().slice(0, 240);
      return NextResponse.json(
        {
          error: {
            code: 'MIDTRANS_REJECTED',
            message: `Midtrans menolak permintaan transaksi: ${detail || 'periksa API key & mode sandbox/production.'}`,
          },
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        error: {
          code: 'PAYMENT_ERROR',
          message: 'Gagal menyiapkan transaksi pembayaran Midtrans. Silakan coba lagi.',
        },
      },
      { status: 500 }
    );
  }
}

export async function handleMidtransWebhookPost(
  req: Request,
  deps: MidtransRouteDeps = defaultDeps
) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = webhookSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Notifikasi Midtrans tidak valid.' } },
        { status: 422 }
      );
    }

    const cfg = deps.getConfig();
    const {
      order_id,
      status_code,
      gross_amount,
      signature_key,
      transaction_status,
      fraud_status,
      transaction_id,
      payment_type,
    } = parsed.data;

    const signatureValid = verifyMidtransSignature({
      orderId: order_id,
      statusCode: status_code,
      grossAmount: gross_amount,
      signatureKey: signature_key,
      serverKey: cfg.serverKey,
    });

    if (!signatureValid) {
      return NextResponse.json(
        { error: { code: 'INVALID_SIGNATURE', message: 'Signature notifikasi tidak valid.' } },
        { status: 401 }
      );
    }

    const payment = await deps.findPaymentByOrderId(order_id);
    if (!payment) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Order pembayaran tidak ditemukan.' } },
        { status: 404 }
      );
    }

    const notifiedAmount = Math.round(Number(gross_amount));
    if (!Number.isFinite(notifiedAmount) || notifiedAmount !== payment.grossAmount) {
      return NextResponse.json(
        { error: { code: 'AMOUNT_MISMATCH', message: 'Nominal pembayaran tidak cocok.' } },
        { status: 422 }
      );
    }

    // Idempotent: settled orders are never processed or extended twice
    if (payment.status === 'settlement') {
      return NextResponse.json(
        { data: { ok: true, idempotent: true, status: 'settlement' } },
        { status: 200 }
      );
    }

    const nextStatus = normalizeMidtransStatus(transaction_status, fraud_status);

    await deps.applyWebhookAtomic({
      payment,
      nextStatus,
      transactionId: transaction_id ?? null,
      paymentType: payment_type ?? null,
      fraudStatus: fraud_status ?? null,
      rawNotification: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json(
      { data: { ok: true, idempotent: false, status: nextStatus } },
      { status: 200 }
    );
  } catch (error) {
    console.error('Midtrans webhook error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Gagal memproses notifikasi pembayaran.' } },
      { status: 500 }
    );
  }
}

export async function handleMidtransStatusGet(
  req: Request,
  deps: MidtransRouteDeps = defaultDeps
) {
  const authResult = await deps.verifyAuth(req);
  if (authResult.status !== 'ok') {
    return authFailure(authResult);
  }

  try {
    const { decoded } = authResult;
    const profile = await deps.getProfile(
      decoded.uid,
      decoded.email || `${decoded.uid}@kaitofin.app`,
      decoded.name,
      Boolean(decoded.email_verified)
    );

    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get('orderId')?.trim();

    let selectedPayment: StoredPayment | null = null;
    if (orderId) {
      const found = await deps.findPaymentByOrderId(orderId);
      if (!found || found.userId !== profile.id) {
        return NextResponse.json(
          { error: { code: 'NOT_FOUND', message: 'Transaksi pembayaran tidak ditemukan.' } },
          { status: 404, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      selectedPayment = found;

      // In Sandbox or when webhook hasn't arrived yet, verify server-to-server with Midtrans Status API
      if (selectedPayment.status === 'pending' && deps.isConfigured()) {
        const statusFetcher = deps.fetchTransactionStatus ?? fetchMidtransTransactionStatus;
        try {
          const remote = await statusFetcher(selectedPayment.orderId, deps.getConfig());
          if (remote) {
            const remoteAmt = Math.round(Number(remote.gross_amount));
            if (Number.isFinite(remoteAmt) && remoteAmt === selectedPayment.grossAmount) {
              const nextStatus = normalizeMidtransStatus(remote.transaction_status, remote.fraud_status);
              if (nextStatus !== 'pending') {
                await deps.applyWebhookAtomic({
                  payment: selectedPayment,
                  nextStatus,
                  transactionId: remote.transaction_id ?? null,
                  paymentType: remote.payment_type ?? null,
                  fraudStatus: remote.fraud_status ?? null,
                  rawNotification: { source: 'status_api_sync', ...remote },
                });
                const refreshed = await deps.findPaymentByOrderId(selectedPayment.orderId);
                if (refreshed) selectedPayment = refreshed;
              }
            }
          }
        } catch (syncError) {
          console.error('Midtrans status auto-sync skipped:', syncError);
        }
      }
    }

    const [history, subscription] = await Promise.all([
      deps.listUserPayments(profile.id),
      deps.getUserSubscription(profile.id),
    ]);

    return NextResponse.json(
      {
        data: {
          payment: selectedPayment
            ? {
                id: selectedPayment.id,
                orderId: selectedPayment.orderId,
                plan: selectedPayment.plan,
                grossAmount: selectedPayment.grossAmount,
                currency: selectedPayment.currency,
                status: selectedPayment.status,
                provider: selectedPayment.provider,
                paymentType: selectedPayment.paymentType,
                paidAt: selectedPayment.paidAt,
                createdAt: selectedPayment.createdAt,
              }
            : null,
          history: history.map((p) => ({
            id: p.id,
            orderId: p.orderId,
            plan: p.plan,
            grossAmount: p.grossAmount,
            currency: p.currency,
            status: p.status,
            provider: p.provider,
            paymentType: p.paymentType,
            paidAt: p.paidAt,
            createdAt: p.createdAt,
          })),
          subscription,
        },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Midtrans status error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Gagal memeriksa status pembayaran.' } },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
