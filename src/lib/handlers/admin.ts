import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
import {
  auditLogs,
  businessProfiles,
  payments,
  profiles,
  subscriptionRequests,
  subscriptions,
  usageQuotas,
  workspaces,
} from '@/src/db/schema.ts';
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
} from '@/src/lib/midtrans.ts';
import { getTodayJakarta } from '@/lib/seed-data';

const adminManageSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('subscription.update'),
      userId: z.string().uuid(),
      plan: z.enum(['free', 'pro']),
      billingPeriod: z.enum(['monthly', 'yearly']).nullable().optional(),
      status: z.enum(['active', 'expired', 'cancelled']),
      endsAt: z.string().max(40).nullable().optional(),
      paymentRef: z.string().max(120).nullable().optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('subscription.revoke_pro'),
      userId: z.string().uuid(),
      reason: z.string().max(240).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('subscription.delete'),
      userId: z.string().uuid(),
      reason: z.string().max(240).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal('payment.sync'),
      orderId: z.string().min(1).max(120),
    })
    .strict(),
  z
    .object({
      action: z.literal('payment.delete'),
      paymentId: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal('request.reject'),
      requestId: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal('request.delete'),
      requestId: z.string().uuid(),
    })
    .strict(),
]);

export interface AdminUserSummary {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  createdAt: string;
  aiUsedToday: number;
  subscription: {
    id: string | null;
    plan: 'free' | 'pro';
    billingPeriod: 'monthly' | 'yearly' | null;
    status: 'active' | 'expired' | 'cancelled';
    startsAt: string | null;
    endsAt: string | null;
    pricePaid: string | null;
    paymentRef: string | null;
    source: string;
  };
}

export interface AdminPaymentSummary {
  id: string;
  userId: string;
  userEmail: string;
  orderId: string;
  plan: 'pro_monthly' | 'pro_yearly';
  grossAmount: number;
  currency: string;
  status: 'pending' | 'settlement' | 'deny' | 'cancel' | 'expire' | 'failure';
  provider: string;
  paymentType: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface AdminAuditLogItem {
  id: string;
  userId: string | null;
  actorEmail: string;
  action: string;
  entity: string;
  entityId: string | null;
  details: unknown;
  createdAt: string;
}

export interface AdminSubscriptionRequestItem {
  id: string;
  userId: string;
  userEmail: string;
  code: string;
  plan: string;
  priceQuoted: string;
  status: string;
  paymentRef: string | null;
  createdAt: string;
}

export interface AdminOverviewData {
  stats: {
    totalUsers: number;
    activeProUsers: number;
    totalSettledPayments: number;
    totalRevenueIdr: number;
    totalAuditLogs: number;
  };
  users: AdminUserSummary[];
  payments: AdminPaymentSummary[];
  auditLogs: AdminAuditLogItem[];
  subscriptionRequests: AdminSubscriptionRequestItem[];
  midtransStatus: {
    enabled: boolean;
    configured: boolean;
    mode: 'sandbox' | 'production';
    hasServerKey: boolean;
    hasClientKey: boolean;
    envDisabled: boolean;
    keyModeMismatch: boolean;
  };
  schemaWarning: string | null;
}

export interface AdminRouteDeps {
  verifyAuth: (req: Request) => Promise<BearerAuthResult>;
  getProfile: (
    uid: string,
    email: string,
    name?: string,
    emailVerified?: boolean
  ) => Promise<{ id: string; email: string; isAdmin: boolean }>;
  loadOverview: () => Promise<AdminOverviewData>;
  updateSubscription: (
    adminId: string,
    input: {
      userId: string;
      plan: 'free' | 'pro';
      billingPeriod?: 'monthly' | 'yearly' | null;
      status: 'active' | 'expired' | 'cancelled';
      endsAt?: string | null;
      paymentRef?: string | null;
    }
  ) => Promise<void>;
  revokePro: (adminId: string, userId: string, reason?: string) => Promise<void>;
  deleteSubscription: (adminId: string, userId: string, reason?: string) => Promise<void>;
  syncPayment: (
    adminId: string,
    orderId: string
  ) => Promise<{ status: string; synced: boolean; notFound?: boolean }>;
  deletePayment: (
    adminId: string,
    paymentId: string
  ) => Promise<'deleted' | 'not_found' | 'settled_protected'>;
  rejectRequest: (adminId: string, requestId: string) => Promise<boolean>;
  deleteRequest: (adminId: string, requestId: string) => Promise<boolean>;
}

const defaultDeps: AdminRouteDeps = {
  verifyAuth: (req) => verifyBearerDetailed(req),
  getProfile: (uid, email, name, emailVerified) =>
    getOrCreateProfile(uid, email, name, emailVerified),

  loadOverview: async () => {
    const today = getTodayJakarta();
    let schemaWarning: string | null = null;

    const loadPaymentsSafe = async () => {
      try {
        return await db
          .select({
            id: payments.id,
            userId: payments.userId,
            userEmail: profiles.email,
            orderId: payments.orderId,
            plan: payments.plan,
            grossAmount: payments.grossAmount,
            currency: payments.currency,
            status: payments.status,
            provider: payments.provider,
            paymentType: payments.paymentType,
            paidAt: payments.paidAt,
            createdAt: payments.createdAt,
          })
          .from(payments)
          .innerJoin(profiles, eq(payments.userId, profiles.id))
          .orderBy(desc(payments.createdAt))
          .limit(100);
      } catch (err) {
        const errObj = err as { code?: string; message?: string; cause?: { code?: string; message?: string } };
        const code = String(errObj?.code || errObj?.cause?.code || '');
        const msg = `${errObj?.message || ''} ${errObj?.cause?.message || ''}`;
        if (code === '42P01' || msg.includes('relation "payments" does not exist')) {
          schemaWarning =
            'Tabel pembayaran (payments) belum tersedia di database. Jalankan `npx drizzle-kit push` agar riwayat & transaksi Midtrans dapat disimpan.';
          return [];
        }
        throw err;
      }
    };

    const [
      allProfiles,
      allSubs,
      allQuotas,
      allPayments,
      allLogs,
      allRequests,
      pricing,
    ] = await Promise.all([
      db.select().from(profiles).orderBy(desc(profiles.createdAt)),
      db.select().from(subscriptions).orderBy(desc(subscriptions.updatedAt)),
      db
        .select()
        .from(usageQuotas)
        .where(and(eq(usageQuotas.feature, 'ai_daily'), eq(usageQuotas.periodStart, today))),
      loadPaymentsSafe(),
      db
        .select({
          id: auditLogs.id,
          userId: auditLogs.userId,
          actorEmail: profiles.email,
          action: auditLogs.action,
          entity: auditLogs.entity,
          entityId: auditLogs.entityId,
          details: auditLogs.details,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(profiles, eq(auditLogs.userId, profiles.id))
        .orderBy(desc(auditLogs.createdAt))
        .limit(200),
      db
        .select({
          id: subscriptionRequests.id,
          userId: subscriptionRequests.userId,
          userEmail: profiles.email,
          code: subscriptionRequests.code,
          plan: subscriptionRequests.plan,
          priceQuoted: subscriptionRequests.priceQuoted,
          status: subscriptionRequests.status,
          paymentRef: subscriptionRequests.paymentRef,
          createdAt: subscriptionRequests.createdAt,
        })
        .from(subscriptionRequests)
        .innerJoin(profiles, eq(subscriptionRequests.userId, profiles.id))
        .orderBy(desc(subscriptionRequests.createdAt))
        .limit(50),
      getPublicPricingConfig(),
    ]);

    const latestSubByUser = new Map<string, (typeof allSubs)[number]>();
    for (const s of allSubs) {
      if (!latestSubByUser.has(s.userId)) {
        latestSubByUser.set(s.userId, s);
      }
    }

    const quotaByUser = new Map<string, number>();
    for (const q of allQuotas) {
      quotaByUser.set(q.userId, q.used);
    }

    const nowMs = Date.now();
    let activeProUsers = 0;

    const users: AdminUserSummary[] = allProfiles.map((p) => {
      const s = latestSubByUser.get(p.id);
      const expired =
        s?.plan === 'pro' &&
        s.endsAt !== null &&
        s.endsAt !== undefined &&
        new Date(s.endsAt).getTime() < nowMs;
      const effectiveStatus = expired
        ? 'expired'
        : ((s?.status as 'active' | 'expired' | 'cancelled') || 'active');
      const effectivePlan = (s?.plan as 'free' | 'pro') || 'free';
      if (effectivePlan === 'pro' && effectiveStatus === 'active') {
        activeProUsers += 1;
      }
      return {
        id: p.id,
        email: p.email,
        displayName: p.displayName,
        isAdmin: p.isAdmin,
        createdAt: p.createdAt.toISOString(),
        aiUsedToday: quotaByUser.get(p.id) ?? 0,
        subscription: {
          id: s?.id ?? null,
          plan: effectivePlan,
          billingPeriod: (s?.billingPeriod as 'monthly' | 'yearly' | null) ?? null,
          status: effectiveStatus,
          startsAt: s?.startsAt ? s.startsAt.toISOString() : null,
          endsAt: s?.endsAt ? s.endsAt.toISOString() : null,
          pricePaid: s?.pricePaid ?? null,
          paymentRef: s?.paymentRef ?? null,
          source: s?.source || 'manual_wa',
        },
      };
    });

    const settledPayments = allPayments.filter((p) => p.status === 'settlement');
    const totalRevenueIdr = settledPayments.reduce((sum, p) => sum + p.grossAmount, 0);

    return {
      stats: {
        totalUsers: users.length,
        activeProUsers,
        totalSettledPayments: settledPayments.length,
        totalRevenueIdr,
        totalAuditLogs: allLogs.length,
      },
      users,
      payments: allPayments.map((p) => ({
        id: p.id,
        userId: p.userId,
        userEmail: p.userEmail,
        orderId: p.orderId,
        plan: p.plan as 'pro_monthly' | 'pro_yearly',
        grossAmount: p.grossAmount,
        currency: p.currency,
        status: p.status as AdminPaymentSummary['status'],
        provider: p.provider,
        paymentType: p.paymentType,
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      })),
      auditLogs: allLogs.map((l) => ({
        id: l.id,
        userId: l.userId,
        actorEmail: l.actorEmail || 'System',
        action: l.action,
        entity: l.entity,
        entityId: l.entityId,
        details: l.details,
        createdAt: l.createdAt.toISOString(),
      })),
      subscriptionRequests: allRequests.map((r) => ({
        id: r.id,
        userId: r.userId,
        userEmail: r.userEmail,
        code: r.code,
        plan: r.plan,
        priceQuoted: r.priceQuoted,
        status: r.status,
        paymentRef: r.paymentRef,
        createdAt: r.createdAt.toISOString(),
      })),
      midtransStatus: {
        enabled: pricing.midtransEnabled,
        configured: pricing.midtransConfigured,
        mode: pricing.midtransMode,
        hasServerKey: pricing.midtransDiagnostics.hasServerKey,
        hasClientKey: pricing.midtransDiagnostics.hasClientKey,
        envDisabled: pricing.midtransDiagnostics.envDisabled,
        keyModeMismatch: pricing.midtransDiagnostics.keyModeMismatch,
      },
      schemaWarning,
    };
  },

  updateSubscription: async (adminId, input) => {
    const now = new Date();
    const parsedEnd = input.endsAt ? new Date(input.endsAt) : null;
    const validEndsAt =
      parsedEnd && !Number.isNaN(parsedEnd.getTime()) ? parsedEnd : null;

    await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.userId, input.userId))
        .orderBy(desc(subscriptions.updatedAt))
        .limit(1);
      const current = existingRows[0];

      if (current) {
        await tx
          .update(subscriptions)
          .set({
            plan: input.plan,
            billingPeriod: input.plan === 'pro' ? (input.billingPeriod ?? 'monthly') : null,
            status: input.status,
            endsAt: input.plan === 'pro' ? validEndsAt : null,
            paymentRef: input.paymentRef !== undefined ? input.paymentRef : current.paymentRef,
            source: 'admin_grant',
            grantedBy: adminId,
            updatedAt: now,
          })
          .where(eq(subscriptions.id, current.id));
      } else {
        await tx.insert(subscriptions).values({
          userId: input.userId,
          plan: input.plan,
          billingPeriod: input.plan === 'pro' ? (input.billingPeriod ?? 'monthly') : null,
          status: input.status,
          startsAt: now,
          endsAt: input.plan === 'pro' ? validEndsAt : null,
          paymentRef: input.paymentRef ?? null,
          source: 'admin_grant',
          grantedBy: adminId,
        });
      }

      if (input.plan === 'pro' && input.status === 'active') {
        const existingBiz = await tx
          .select()
          .from(workspaces)
          .where(and(eq(workspaces.ownerId, input.userId), eq(workspaces.type, 'business')));
        if (existingBiz.length === 0) {
          const [bizWs] = await tx
            .insert(workspaces)
            .values({
              ownerId: input.userId,
              type: 'business',
              name: 'Usaha Saya',
              currency: 'IDR',
            })
            .returning();
          await tx.insert(businessProfiles).values({
            workspaceId: bizWs.id,
            businessName: 'Usaha Saya',
          });
        }
      }

      await tx.insert(auditLogs).values({
        userId: adminId,
        action: 'admin.subscription_update',
        entity: 'subscriptions',
        entityId: input.userId,
        details: {
          plan: input.plan,
          billingPeriod: input.billingPeriod ?? null,
          status: input.status,
          endsAt: validEndsAt ? validEndsAt.toISOString() : null,
          paymentRef: input.paymentRef ?? null,
        },
      });
    });
  },

  revokePro: async (adminId, userId, reason) => {
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(subscriptions)
        .set({
          plan: 'free',
          billingPeriod: null,
          status: 'cancelled',
          endsAt: null,
          grantedBy: adminId,
          updatedAt: now,
        })
        .where(eq(subscriptions.userId, userId));

      await tx.insert(auditLogs).values({
        userId: adminId,
        action: 'admin.subscription_revoke',
        entity: 'subscriptions',
        entityId: userId,
        details: { reason: reason || 'Dicabut oleh admin' },
      });
    });
  },

  deleteSubscription: async (adminId, userId, reason) => {
    await db.transaction(async (tx) => {
      await tx.delete(subscriptions).where(eq(subscriptions.userId, userId));
      await tx.insert(auditLogs).values({
        userId: adminId,
        action: 'admin.delete_subscription',
        entity: 'subscriptions',
        entityId: userId,
        details: { reason: reason || 'Langganan dihapus dan direset ke Free oleh admin' },
      });
    });
  },

  syncPayment: async (adminId, orderId) => {
    const rows = await db
      .select()
      .from(payments)
      .where(eq(payments.orderId, orderId))
      .limit(1);
    const payment = rows[0];
    if (!payment) return { status: 'not_found', synced: false, notFound: true };
    if (!isMidtransConfigured()) return { status: payment.status, synced: false };

    const remote = await fetchMidtransTransactionStatus(orderId, getMidtransConfig());
    if (!remote) return { status: payment.status, synced: false };

    const remoteAmt = Math.round(Number(remote.gross_amount));
    if (!Number.isFinite(remoteAmt) || remoteAmt !== payment.grossAmount) {
      return { status: payment.status, synced: false };
    }

    const nextStatus = normalizeMidtransStatus(remote.transaction_status, remote.fraud_status);
    if (nextStatus === payment.status) {
      return { status: payment.status, synced: false };
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(payments)
        .set({
          status: nextStatus,
          midtransTransactionId: remote.transaction_id ?? payment.midtransTransactionId,
          paymentType: remote.payment_type ?? payment.paymentType,
          fraudStatus: remote.fraud_status ?? payment.fraudStatus,
          rawNotification: { source: 'admin_manual_sync', ...remote },
          paidAt: nextStatus === 'settlement' ? now : payment.paidAt,
          updatedAt: now,
        })
        .where(eq(payments.id, payment.id));

      if (nextStatus === 'settlement' && payment.status !== 'settlement') {
        await activateOrExtendProSubscriptionTx(tx, {
          userId: payment.userId,
          plan: payment.plan as 'pro_monthly' | 'pro_yearly',
          pricePaid: `${payment.grossAmount}.00`,
          paymentRef: payment.orderId,
          source: 'midtrans',
          grantedBy: adminId,
          auditEntityId: payment.id,
          auditAction: 'admin.payment_sync_settlement',
        });
      } else {
        await tx.insert(auditLogs).values({
          userId: adminId,
          action: 'admin.payment_sync',
          entity: 'payments',
          entityId: payment.id,
          details: { orderId, previousStatus: payment.status, nextStatus },
        });
      }
    });

    return { status: nextStatus, synced: true };
  },

  deletePayment: async (adminId, paymentId) => {
    const rows = await db
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);
    const target = rows[0];
    if (!target) return 'not_found';
    if (target.status === 'settlement') return 'settled_protected';

    await db.transaction(async (tx) => {
      await tx.delete(payments).where(eq(payments.id, paymentId));
      await tx.insert(auditLogs).values({
        userId: adminId,
        action: 'admin.payment_delete',
        entity: 'payments',
        entityId: paymentId,
        details: { orderId: target.orderId, status: target.status, grossAmount: target.grossAmount },
      });
    });
    return 'deleted';
  },

  rejectRequest: async (adminId, requestId) => {
    const now = new Date();
    const updated = await db
      .update(subscriptionRequests)
      .set({ status: 'rejected', handledBy: adminId, handledAt: now })
      .where(eq(subscriptionRequests.id, requestId))
      .returning();
    if (!updated[0]) return false;
    await db.insert(auditLogs).values({
      userId: adminId,
      action: 'admin.request_reject',
      entity: 'subscription_requests',
      entityId: requestId,
    });
    return true;
  },

  deleteRequest: async (adminId, requestId) => {
    const deleted = await db
      .delete(subscriptionRequests)
      .where(eq(subscriptionRequests.id, requestId))
      .returning();
    if (!deleted[0]) return false;
    await db.insert(auditLogs).values({
      userId: adminId,
      action: 'admin.request_delete',
      entity: 'subscription_requests',
      entityId: requestId,
    });
    return true;
  },
};

async function requireAdmin(req: Request, deps: AdminRouteDeps) {
  const authResult = await deps.verifyAuth(req);
  if (authResult.status !== 'ok') {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          error: {
            code: authResult.status === 'expired' ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED',
            message: 'Silakan masuk terlebih dahulu.',
          },
        },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  const { decoded } = authResult;
  const profile = await deps.getProfile(
    decoded.uid,
    decoded.email || `${decoded.uid}@kaitofin.app`,
    decoded.name,
    Boolean(decoded.email_verified)
  );
  if (!profile.isAdmin) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: { code: 'FORBIDDEN', message: 'Akses khusus administrator KaitoFin.' } },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  return { ok: true as const, profile };
}

export async function handleAdminOverviewGet(
  req: Request,
  deps: AdminRouteDeps = defaultDeps
) {
  try {
    const guard = await requireAdmin(req, deps);
    if (!guard.ok) return guard.response;
    const overview = await deps.loadOverview();
    return NextResponse.json(
      { data: overview },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Admin overview error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Gagal memuat data admin panel.' } },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function handleAdminManagePost(
  req: Request,
  deps: AdminRouteDeps = defaultDeps
) {
  try {
    const guard = await requireAdmin(req, deps);
    if (!guard.ok) return guard.response;

    const body = await req.json().catch(() => null);
    const parsed = adminManageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Perintah admin tidak valid.' } },
        { status: 422 }
      );
    }

    const input = parsed.data;
    const adminId = guard.profile.id;

    if (input.action === 'subscription.update') {
      await deps.updateSubscription(adminId, input);
      return NextResponse.json({ data: { ok: true } }, { status: 200 });
    }

    if (input.action === 'subscription.revoke_pro') {
      await deps.revokePro(adminId, input.userId, input.reason);
      return NextResponse.json({ data: { ok: true } }, { status: 200 });
    }

    if (input.action === 'subscription.delete') {
      await deps.deleteSubscription(adminId, input.userId, input.reason);
      return NextResponse.json({ data: { ok: true, deleted: true } }, { status: 200 });
    }

    if (input.action === 'payment.sync') {
      const result = await deps.syncPayment(adminId, input.orderId);
      if (result.notFound) {
        return NextResponse.json(
          { error: { code: 'NOT_FOUND', message: 'Order pembayaran tidak ditemukan.' } },
          { status: 404 }
        );
      }
      return NextResponse.json({ data: result }, { status: 200 });
    }

    if (input.action === 'payment.delete') {
      const outcome = await deps.deletePayment(adminId, input.paymentId);
      if (outcome === 'not_found') {
        return NextResponse.json(
          { error: { code: 'NOT_FOUND', message: 'Data pembayaran tidak ditemukan.' } },
          { status: 404 }
        );
      }
      if (outcome === 'settled_protected') {
        return NextResponse.json(
          {
            error: {
              code: 'PAYMENT_SETTLED_PROTECTED',
              message: 'Pembayaran yang sudah lunas (settlement) tidak dapat dihapus untuk menjaga jejak audit.',
            },
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ data: { deleted: true } }, { status: 200 });
    }

    if (input.action === 'request.reject') {
      const ok = await deps.rejectRequest(adminId, input.requestId);
      if (!ok) {
        return NextResponse.json(
          { error: { code: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' } },
          { status: 404 }
        );
      }
      return NextResponse.json({ data: { rejected: true } }, { status: 200 });
    }

    if (input.action === 'request.delete') {
      const ok = await deps.deleteRequest(adminId, input.requestId);
      if (!ok) {
        return NextResponse.json(
          { error: { code: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' } },
          { status: 404 }
        );
      }
      return NextResponse.json({ data: { deleted: true } }, { status: 200 });
    }

    return NextResponse.json(
      { error: { code: 'UNKNOWN_ACTION', message: 'Aksi tidak dikenal.' } },
      { status: 400 }
    );
  } catch (error) {
    console.error('Admin manage error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Gagal menjalankan aksi admin.' } },
      { status: 500 }
    );
  }
}
