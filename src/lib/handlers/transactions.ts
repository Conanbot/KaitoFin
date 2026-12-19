import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyBearerDetailed, type BearerAuthResult } from '@/src/lib/auth-server.ts';
import {
  createAtomicTransaction,
  getOrCreateProfile,
  softDeleteAtomicTransaction,
  updateAtomicTransaction,
} from '@/src/db/service.ts';
import { parseMoneyToCents } from '@/lib/finance';

const positiveAmountSchema = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/)
  .refine((val) => parseMoneyToCents(val) > 0, 'Nominal harus lebih dari 0.');

const baseTxFields = {
  workspaceId: z.string().uuid(),
  type: z.enum(['expense', 'income', 'transfer', 'investment', 'owner_contribution', 'owner_withdrawal']),
  amount: positiveAmountSchema,
  accountId: z.string().uuid(),
  toAccountId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  liabilityId: z.string().uuid().nullable().optional(),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().max(240).default(''),
  notes: z.string().max(1000).nullable().optional(),
  paymentMethod: z.string().max(40).nullable().optional(),
  reimbursementStatus: z.enum(['pending', 'settled']).nullable().optional(),
};

const createTxSchema = z
  .object({
    ...baseTxFields,
    idempotencyKey: z.string().max(120).nullable().optional(),
  })
  .strict();

const updateTxSchema = z
  .object({
    id: z.string().uuid(),
    ...baseTxFields,
  })
  .strict();

export interface TransactionsRouteDeps {
  verifyAuth: (req: Request) => Promise<BearerAuthResult>;
  getProfile: (uid: string, email: string, name?: string, emailVerified?: boolean) => Promise<{ id: string }>;
  createTx: typeof createAtomicTransaction;
  updateTx: typeof updateAtomicTransaction;
  deleteTx: typeof softDeleteAtomicTransaction;
}

const defaultDeps: TransactionsRouteDeps = {
  verifyAuth: (req) => verifyBearerDetailed(req),
  getProfile: (uid, email, name, emailVerified) => getOrCreateProfile(uid, email, name, emailVerified),
  createTx: createAtomicTransaction,
  updateTx: updateAtomicTransaction,
  deleteTx: softDeleteAtomicTransaction,
};

function mapAuthFailure(authResult: Exclude<BearerAuthResult, { status: 'ok' }>) {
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

function mapTransactionError(error: unknown, fallbackMessage: string) {
  const msg = error instanceof Error ? error.message : 'INTERNAL';
  if (msg.startsWith('INSUFFICIENT_BALANCE:')) {
    return NextResponse.json(
      { error: { code: 'INSUFFICIENT_BALANCE', message: msg.replace('INSUFFICIENT_BALANCE:', '') } },
      { status: 422 }
    );
  }
  if (msg === 'INVALID_AMOUNT') {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Nominal harus lebih dari 0.' } },
      { status: 422 }
    );
  }
  if (msg === 'ACCOUNT_NOT_FOUND' || msg === 'DEST_ACCOUNT_NOT_FOUND') {
    return NextResponse.json(
      { error: { code: 'ACCOUNT_NOT_FOUND', message: 'Rekening tidak ditemukan di workspace ini.' } },
      { status: 422 }
    );
  }
  if (msg === 'CATEGORY_NOT_FOUND') {
    return NextResponse.json(
      { error: { code: 'CATEGORY_NOT_FOUND', message: 'Kategori tidak ditemukan di workspace ini.' } },
      { status: 422 }
    );
  }
  if (msg === 'INVALID_TRANSFER_ACCOUNTS') {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Rekening asal dan tujuan transfer harus berbeda.' } },
      { status: 422 }
    );
  }
  if (msg === 'BUSINESS_ONLY_TX_TYPE') {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Setor modal dan prive hanya diperbolehkan di workspace Bisnis.' } },
      { status: 422 }
    );
  }
  if (msg === 'TX_NOT_FOUND') {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Transaksi tidak ditemukan.' } },
      { status: 404 }
    );
  }
  if (msg === 'FORBIDDEN_WORKSPACE') {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Akses workspace ditolak.' } },
      { status: 403 }
    );
  }
  if (msg === 'PRO_REQUIRED') {
    return NextResponse.json(
      { error: { code: 'PRO_REQUIRED', message: 'Fitur Business memerlukan paket Pro aktif.' } },
      { status: 403 }
    );
  }
  console.error('Transaction route error:', error);
  return NextResponse.json(
    { error: { code: 'INTERNAL', message: fallbackMessage } },
    { status: 500 }
  );
}

export async function handleTransactionsPost(req: Request, deps: TransactionsRouteDeps = defaultDeps) {
  const authResult = await deps.verifyAuth(req);
  if (authResult.status !== 'ok') {
    return mapAuthFailure(authResult);
  }

  try {
    const body = await req.json();
    const parsed = createTxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Data transaksi tidak valid.' } },
        { status: 422 }
      );
    }

    const { decoded } = authResult;
    const profile = await deps.getProfile(
      decoded.uid,
      decoded.email || `${decoded.uid}@kaitofin.app`,
      decoded.name,
      Boolean(decoded.email_verified)
    );

    const tx = await deps.createTx({
      userId: profile.id,
      ...parsed.data,
    });

    return NextResponse.json({ data: tx }, { status: 201 });
  } catch (error) {
    return mapTransactionError(error, 'Gagal menyimpan transaksi.');
  }
}

export async function handleTransactionsPatch(req: Request, deps: TransactionsRouteDeps = defaultDeps) {
  const authResult = await deps.verifyAuth(req);
  if (authResult.status !== 'ok') {
    return mapAuthFailure(authResult);
  }

  try {
    const body = await req.json();
    const parsed = updateTxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Data perubahan transaksi tidak valid.' } },
        { status: 422 }
      );
    }

    const { decoded } = authResult;
    const profile = await deps.getProfile(
      decoded.uid,
      decoded.email || `${decoded.uid}@kaitofin.app`,
      decoded.name,
      Boolean(decoded.email_verified)
    );

    const { id, ...rest } = parsed.data;
    const updated = await deps.updateTx({
      userId: profile.id,
      transactionId: id,
      ...rest,
    });

    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (error) {
    return mapTransactionError(error, 'Gagal memperbarui transaksi.');
  }
}

export async function handleTransactionsDelete(req: Request, deps: TransactionsRouteDeps = defaultDeps) {
  const authResult = await deps.verifyAuth(req);
  if (authResult.status !== 'ok') {
    return mapAuthFailure(authResult);
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const workspaceId = searchParams.get('workspaceId');
    const uuidSchema = z.string().uuid();
    if (!id || !workspaceId || !uuidSchema.safeParse(id).success || !uuidSchema.safeParse(workspaceId).success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Parameter id dan workspaceId harus UUID valid.' } },
        { status: 422 }
      );
    }

    const { decoded } = authResult;
    const profile = await deps.getProfile(
      decoded.uid,
      decoded.email || `${decoded.uid}@kaitofin.app`,
      decoded.name,
      Boolean(decoded.email_verified)
    );

    await deps.deleteTx(profile.id, workspaceId, id);
    return NextResponse.json({ data: { deleted: true } }, { status: 200 });
  } catch (error) {
    return mapTransactionError(error, 'Gagal menghapus transaksi.');
  }
}
