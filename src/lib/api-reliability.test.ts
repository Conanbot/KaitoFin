import test from 'node:test';
import assert from 'node:assert/strict';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  classifyGeminiError,
  computeBackoffDelayMs,
  executeGeminiWithRetry,
  parseRetryAfterMs,
} from './gemini.ts';
import { verifyBearerDetailed, type BearerAuthResult } from './auth-server.ts';
import { fetchWithTokenRefresh } from './auth-fetch.ts';
import {
  handleNlParsePost,
  NL_JSON_SCHEMA,
} from './handlers/ai-nl-parse.ts';
import {
  handleReceiptPost,
  RECEIPT_JSON_SCHEMA,
} from './handlers/ai-receipt.ts';
import {
  handleTransactionsDelete,
  handleTransactionsPatch,
  handleTransactionsPost,
  type TransactionsRouteDeps,
} from './handlers/transactions.ts';
import { handleBootstrapGet } from './handlers/bootstrap.ts';
import {
  calculateAccountBalances,
  canWithdrawFromAccount,
  parseMoneyToCents,
  summarizePeriodTransactions,
} from '../../lib/finance';
import { createEmptyCloudState } from '../../lib/seed-data';
import type { Account, Transaction } from '../../lib/types';

// ---------- Shared Test Helpers ----------

const FAKE_USER_DECODED = {
  uid: 'uid-alice-123',
  email: 'alice@example.com',
  name: 'Alice',
} as unknown as DecodedIdToken;

const OK_AUTH: BearerAuthResult = { status: 'ok', decoded: FAKE_USER_DECODED };
const NO_SLEEP = async () => {};

function createHttpError(status: number, message: string, headers?: Record<string, string>) {
  const err = new Error(message) as Error & {
    status: number;
    headers?: Record<string, string>;
  };
  err.status = status;
  if (headers) err.headers = headers;
  return err;
}

const WS_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_WS_ID = '99999999-9999-4999-8999-999999999999';
const ACC_A = '22222222-2222-4222-8222-222222222222';
const ACC_B = '33333333-3333-4333-8333-333333333333';
const CAT_FOOD = '44444444-4444-4444-8444-444444444444';
const TX_1 = '55555555-5555-4555-8555-555555555555';
const TX_MISSING = '66666666-6666-4666-8666-666666666666';

// ============================================================================
// 1. GEMINI RELIABILITY & AI ROUTE TESTS (100% Mocked — 0 API Quota Used)
// ============================================================================

test('Gemini: successful NL parse returns validated draft and consumes quota once', async () => {
  let quotaConsumed = 0;
  let capturedSchema: unknown = null;

  const req = new Request('http://localhost:3000/api/v1/ai/nl-parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
    body: JSON.stringify({
      text: 'Belanja makan siang bersama tim proyek',
      accountNames: ['SeaBank', 'DANA'],
      categoryNames: ['Makanan', 'Transportasi'],
      forceAi: true,
    }),
  });

  const res = await handleNlParsePost(req, {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    checkQuota: async () => ({ allowed: true, used: 0, limit: 5, unlimited: false }),
    consumeQuota: async () => {
      quotaConsumed += 1;
      return { allowed: true, used: 1, limit: 5, unlimited: false };
    },
    primaryModel: 'gemini-primary-test',
    fallbackModel: 'gemini-fallback-test',
    retryOptions: { sleepFn: NO_SLEEP, randomFn: () => 0.5 },
    today: '2026-12-18',
    invokeModel: async ({ model, schema }) => {
      assert.equal(model, 'gemini-primary-test');
      capturedSchema = schema;
      return JSON.stringify({
        drafts: [
          {
            type: 'expense',
            amount: 125000,
            description: 'Makan siang tim proyek',
            account_name: 'SeaBank',
            category_name: 'Makanan',
            confidence: 0.94,
          },
        ],
      });
    },
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.drafts.length, 1);
  assert.equal(body.data.drafts[0].amount, 125000);
  assert.equal(body.data.drafts[0].account_name, 'SeaBank');
  assert.equal(body.data.drafts[0].category_name, 'Makanan');
  assert.equal(body.data.modelUsed, 'gemini-primary-test');
  assert.equal(body.data.usedFallback, false);
  assert.equal(quotaConsumed, 1);
  assert.deepEqual(capturedSchema, NL_JSON_SCHEMA);
});

test('Gemini: HTTP 503 triggers bounded exponential backoff with jitter and recovers on retry', async () => {
  let calls = 0;
  const slept: number[] = [];

  const result = await executeGeminiWithRetry({
    primaryModel: 'gemini-primary',
    fallbackModel: 'gemini-fallback',
    maxPrimaryAttempts: 3,
    baseDelayMs: 500,
    maxDelayMs: 4000,
    randomFn: () => 0.5,
    sleepFn: async (ms) => {
      slept.push(ms);
    },
    invoke: async (model) => {
      calls += 1;
      assert.equal(model, 'gemini-primary');
      if (calls < 3) {
        throw createHttpError(503, '503 gemini-3.8-flash is currently experiencing high demand.');
      }
      return '{"drafts":[]}';
    },
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.attempts, 3);
    assert.equal(result.usedFallback, false);
    assert.equal(slept.length, 2);
    // Attempt 0: 500 + 25%*0.5*500 = 563; Attempt 1: 1000 + 25%*0.5*1000 = 1125
    assert.ok(slept[1] > slept[0], 'exponential backoff must grow across attempts');
  }
});

test('Gemini: HTTP 429 is classified as retryable RATE_LIMITED and propagates Retry-After when exhausted', async () => {
  let quotaConsumed = 0;

  const req = new Request('http://localhost:3000/api/v1/ai/nl-parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
    body: JSON.stringify({
      text: 'Bayar listrik bulanan apartemen',
      accountNames: ['SeaBank'],
      categoryNames: ['Tagihan'],
      forceAi: true,
    }),
  });

  const res = await handleNlParsePost(req, {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    checkQuota: async () => ({ allowed: true, used: 0, limit: 5, unlimited: false }),
    consumeQuota: async () => {
      quotaConsumed += 1;
      return { allowed: true, used: 1, limit: 5, unlimited: false };
    },
    primaryModel: 'gemini-primary',
    fallbackModel: null,
    retryOptions: { maxPrimaryAttempts: 2, sleepFn: NO_SLEEP, randomFn: () => 0 },
    invokeModel: async () => {
      throw createHttpError(429, '429 Too Many Requests', { 'retry-after': '15' });
    },
  });

  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '15');
  const body = await res.json();
  assert.equal(body.error.code, 'AI_RATE_LIMITED');
  assert.equal(body.error.retryable, true);
  assert.equal(quotaConsumed, 0);
});

test('Gemini: HTTP 401 does NOT retry and does NOT trigger fallback', async () => {
  const calledModels: string[] = [];
  let quotaConsumed = 0;

  const req = new Request('http://localhost:3000/api/v1/ai/nl-parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
    body: JSON.stringify({ text: 'Beli buku referensi', forceAi: true }),
  });

  const res = await handleNlParsePost(req, {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    checkQuota: async () => ({ allowed: true, used: 0, limit: 5, unlimited: false }),
    consumeQuota: async () => {
      quotaConsumed += 1;
      return { allowed: true, used: 1, limit: 5, unlimited: false };
    },
    primaryModel: 'gemini-primary',
    fallbackModel: 'gemini-fallback',
    retryOptions: { maxPrimaryAttempts: 3, sleepFn: NO_SLEEP },
    invokeModel: async ({ model }) => {
      calledModels.push(model);
      throw createHttpError(401, '401 Unauthorized API key');
    },
  });

  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.error.code, 'AI_AUTH_ERROR');
  assert.equal(body.error.retryable, false);
  assert.deepEqual(calledModels, ['gemini-primary']);
  assert.equal(quotaConsumed, 0);
});

test('Gemini: HTTP 400 and HTTP 403 do NOT retry and do NOT trigger fallback', async () => {
  const err400 = classifyGeminiError(createHttpError(400, '400 INVALID_ARGUMENT'));
  assert.equal(err400.kind, 'BAD_REQUEST');
  assert.equal(err400.retryable, false);
  assert.equal(err400.fallbackEligible, false);

  const err403 = classifyGeminiError(createHttpError(403, '403 PERMISSION_DENIED'));
  assert.equal(err403.kind, 'FORBIDDEN');
  assert.equal(err403.retryable, false);
  assert.equal(err403.fallbackEligible, false);

  const calledModels: string[] = [];
  const req = new Request('http://localhost:3000/api/v1/ai/nl-parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
    body: JSON.stringify({ text: 'Beli perlengkapan kantor', forceAi: true }),
  });

  const res400 = await handleNlParsePost(req, {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    checkQuota: async () => ({ allowed: true, used: 0, limit: 5, unlimited: false }),
    consumeQuota: async () => ({ allowed: true, used: 1, limit: 5, unlimited: false }),
    primaryModel: 'gemini-primary',
    fallbackModel: 'gemini-fallback',
    retryOptions: { maxPrimaryAttempts: 3, sleepFn: NO_SLEEP },
    invokeModel: async ({ model }) => {
      calledModels.push(model);
      throw createHttpError(400, '400 Bad Request');
    },
  });

  assert.equal(res400.status, 422);
  const body400 = await res400.json();
  assert.equal(body400.error.code, 'AI_BAD_REQUEST');
  assert.deepEqual(calledModels, ['gemini-primary']);
});

test('Gemini: Retry-After header (numeric seconds and HTTP-date) is parsed and honored in backoff', () => {
  const numericMs = parseRetryAfterMs(createHttpError(503, 'High demand', { 'retry-after': '30' }));
  assert.equal(numericMs, 30000);

  const now = Date.UTC(2026, 11, 18, 12, 0, 0);
  const futureDate = new Date(now + 12_000).toUTCString();
  const dateMs = parseRetryAfterMs(createHttpError(503, 'High demand', { 'Retry-After': futureDate }), now);
  assert.equal(dateMs, 12000);

  const delay = computeBackoffDelayMs({
    attempt: 0,
    baseDelayMs: 400,
    maxDelayMs: 3000,
    retryAfterMs: 30_000,
    maxRetryAfterMs: 8000,
    randomFn: () => 0,
  });
  assert.equal(delay, 8000);

  const smallRetryAfter = computeBackoffDelayMs({
    attempt: 0,
    baseDelayMs: 400,
    maxDelayMs: 3000,
    retryAfterMs: 2500,
    maxRetryAfterMs: 8000,
    randomFn: () => 0,
  });
  assert.equal(smallRetryAfter, 2500);
});

test('Gemini: retry exhaustion stops strictly at configured maxPrimaryAttempts (no infinite retry)', async () => {
  let invocations = 0;
  const result = await executeGeminiWithRetry({
    primaryModel: 'gemini-primary',
    fallbackModel: null,
    maxPrimaryAttempts: 3,
    sleepFn: NO_SLEEP,
    randomFn: () => 0,
    invoke: async () => {
      invocations += 1;
      throw createHttpError(503, '503 high demand', { 'retry-after': '30' });
    },
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(invocations, 3);
    assert.equal(result.attempts, 3);
    assert.equal(result.triedFallback, false);
    assert.equal(result.error.kind, 'SERVICE_UNAVAILABLE');
  }
});

test('Gemini: fallback model succeeds with identical schema when primary returns 503', async () => {
  const calls: Array<{ model: string; schema: unknown }> = [];

  const req = new Request('http://localhost:3000/api/v1/ai/receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
    body: JSON.stringify({
      imageBase64: 'A'.repeat(160),
      mimeType: 'image/jpeg',
      categoryNames: ['Makanan', 'Belanja'],
    }),
  });

  const res = await handleReceiptPost(req, {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    checkQuota: async () => ({ allowed: true, used: 0, limit: 5, unlimited: false }),
    consumeQuota: async () => ({ allowed: true, used: 1, limit: 5, unlimited: false }),
    primaryModel: 'gemini-vision-primary',
    fallbackModel: 'gemini-vision-fallback',
    retryOptions: { maxPrimaryAttempts: 2, maxFallbackAttempts: 2, sleepFn: NO_SLEEP, randomFn: () => 0 },
    today: '2026-12-18',
    invokeModel: async ({ model, schema }) => {
      calls.push({ model, schema });
      if (model === 'gemini-vision-primary') {
        throw createHttpError(503, '503 high demand', { 'retry-after': '30' });
      }
      return JSON.stringify({
        is_receipt: true,
        merchant_name: 'Alfamart Sudirman',
        transaction_date: '2026-12-18',
        total: 42500,
        suggested_category_name: 'Belanja',
        confidence: 0.91,
      });
    },
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.status, 'draft');
  assert.equal(body.data.modelUsed, 'gemini-vision-fallback');
  assert.equal(body.data.usedFallback, true);
  assert.equal(body.data.extracted.merchant_name, 'Alfamart Sudirman');
  assert.equal(body.data.extracted.total, 42500);

  // Verify fallback received identical JSON schema as primary
  assert.equal(calls.length, 3); // 2 primary attempts + 1 fallback success
  assert.equal(calls[0].model, 'gemini-vision-primary');
  assert.equal(calls[2].model, 'gemini-vision-fallback');
  assert.deepEqual(calls[0].schema, RECEIPT_JSON_SCHEMA);
  assert.deepEqual(calls[2].schema, RECEIPT_JSON_SCHEMA);
});

test('Gemini: all models unavailable returns 503 with exact Indonesian UX message and does not consume quota', async () => {
  let quotaConsumed = 0;

  const req = new Request('http://localhost:3000/api/v1/ai/nl-parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
    body: JSON.stringify({ text: 'Beli bensin motor dan parkir', forceAi: true }),
  });

  const res = await handleNlParsePost(req, {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    checkQuota: async () => ({ allowed: true, used: 0, limit: 5, unlimited: false }),
    consumeQuota: async () => {
      quotaConsumed += 1;
      return { allowed: true, used: 1, limit: 5, unlimited: false };
    },
    primaryModel: 'gemini-primary',
    fallbackModel: 'gemini-fallback',
    retryOptions: { maxPrimaryAttempts: 2, maxFallbackAttempts: 2, sleepFn: NO_SLEEP, randomFn: () => 0 },
    invokeModel: async () => {
      throw createHttpError(503, '503 high demand', { 'retry-after': '30' });
    },
  });

  assert.equal(res.status, 503);
  assert.equal(res.headers.get('Retry-After'), '30');
  const body = await res.json();
  assert.equal(body.error.code, 'AI_UNAVAILABLE');
  assert.equal(
    body.error.message,
    'AI sedang sibuk. Transaksimu belum disimpan. Silakan coba lagi atau lanjutkan dengan input manual.'
  );
  assert.equal(body.error.retryable, true);
  assert.equal(quotaConsumed, 0);
});

test('Gemini: invalid JSON output fails backend validation with 502 and does not consume quota', async () => {
  let quotaConsumed = 0;

  const req = new Request('http://localhost:3000/api/v1/ai/nl-parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
    body: JSON.stringify({ text: 'Makan sore di warung', forceAi: true }),
  });

  const res = await handleNlParsePost(req, {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    checkQuota: async () => ({ allowed: true, used: 0, limit: 5, unlimited: false }),
    consumeQuota: async () => {
      quotaConsumed += 1;
      return { allowed: true, used: 1, limit: 5, unlimited: false };
    },
    primaryModel: 'gemini-primary',
    fallbackModel: null,
    retryOptions: { maxPrimaryAttempts: 1, sleepFn: NO_SLEEP },
    invokeModel: async () => '{not-valid-json',
  });

  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.error.code, 'AI_INVALID_RESPONSE');
  assert.equal(quotaConsumed, 0);
});

test('Gemini: invalid extracted transaction (negative amount / empty description) fails backend Zod validation', async () => {
  let quotaConsumed = 0;

  const req = new Request('http://localhost:3000/api/v1/ai/nl-parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fake' },
    body: JSON.stringify({ text: 'Pengeluaran tidak jelas', forceAi: true }),
  });

  const res = await handleNlParsePost(req, {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    checkQuota: async () => ({ allowed: true, used: 0, limit: 5, unlimited: false }),
    consumeQuota: async () => {
      quotaConsumed += 1;
      return { allowed: true, used: 1, limit: 5, unlimited: false };
    },
    primaryModel: 'gemini-primary',
    fallbackModel: null,
    retryOptions: { maxPrimaryAttempts: 1, sleepFn: NO_SLEEP },
    invokeModel: async () =>
      JSON.stringify({
        drafts: [{ type: 'expense', amount: -5000, description: '' }],
      }),
  });

  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.error.code, 'AI_INVALID_RESPONSE');
  assert.equal(quotaConsumed, 0);
});

// ============================================================================
// 2. TRANSACTIONS API TESTS (Create, Update/PATCH, Delete, Auth, Balance, Transfer)
// ============================================================================

function createInMemoryTxDeps(): {
  deps: TransactionsRouteDeps;
  accounts: Account[];
  transactions: Transaction[];
} {
  const accounts: Account[] = [
    {
      id: ACC_A,
      workspaceId: WS_ID,
      name: 'SeaBank',
      kind: 'bank',
      openingBalance: '1000000.00',
      allowNegative: false,
      icon: 'Landmark',
      color: '#C7EAF0',
      isActive: true,
      sortOrder: 1,
    },
    {
      id: ACC_B,
      workspaceId: WS_ID,
      name: 'DANA',
      kind: 'ewallet',
      openingBalance: '200000.00',
      allowNegative: false,
      icon: 'Smartphone',
      color: '#FFE9A8',
      isActive: true,
      sortOrder: 2,
    },
  ];
  const transactions: Transaction[] = [];

  const ensureOwnership = (workspaceId: string) => {
    if (workspaceId !== WS_ID) {
      throw new Error('FORBIDDEN_WORKSPACE');
    }
  };

  const verifyBalances = (candidateTxs: Transaction[]) => {
    const balances = calculateAccountBalances(accounts, candidateTxs);
    for (const acc of accounts) {
      if (!acc.allowNegative && (balances[acc.id] ?? 0) < 0) {
        throw new Error(`INSUFFICIENT_BALANCE:Saldo rekening ${acc.name} tidak mencukupi.`);
      }
    }
  };

  const deps: TransactionsRouteDeps = {
    verifyAuth: async () => OK_AUTH,
    getProfile: async () => ({ id: 'prof-1' }),
    createTx: (async (input: {
      workspaceId: string;
      type: Transaction['type'];
      amount: string;
      accountId: string;
      toAccountId?: string | null;
      categoryId?: string | null;
      occurredOn: string;
      description: string;
    }) => {
      ensureOwnership(input.workspaceId);
      if (input.type === 'transfer' && (!input.toAccountId || input.toAccountId === input.accountId)) {
        throw new Error('INVALID_TRANSFER_ACCOUNTS');
      }
      const acc = accounts.find((a) => a.id === input.accountId);
      if (!acc) throw new Error('ACCOUNT_NOT_FOUND');
      const balances = calculateAccountBalances(accounts, transactions);
      if (input.type === 'expense' || input.type === 'transfer' || input.type === 'owner_withdrawal') {
        const check = canWithdrawFromAccount(acc, balances[acc.id] ?? 0, parseMoneyToCents(input.amount));
        if (!check.allowed) throw new Error(`INSUFFICIENT_BALANCE:${check.reason}`);
      }
      const created: Transaction = {
        id: TX_1,
        workspaceId: input.workspaceId,
        type: input.type,
        amount: input.amount,
        accountId: input.accountId,
        toAccountId: input.type === 'transfer' ? input.toAccountId ?? null : null,
        categoryId: input.type === 'transfer' ? null : input.categoryId ?? null,
        occurredAt: `${input.occurredOn}T08:00:00Z`,
        occurredOn: input.occurredOn,
        description: input.description,
      };
      transactions.push(created);
      return created;
    }) as unknown as TransactionsRouteDeps['createTx'],
    updateTx: (async (input: {
      workspaceId: string;
      transactionId: string;
      type: Transaction['type'];
      amount: string;
      accountId: string;
      toAccountId?: string | null;
      categoryId?: string | null;
      occurredOn: string;
      description: string;
    }) => {
      ensureOwnership(input.workspaceId);
      const idx = transactions.findIndex((t) => t.id === input.transactionId && !t.deletedAt);
      if (idx === -1) throw new Error('TX_NOT_FOUND');
      if (input.type === 'transfer' && (!input.toAccountId || input.toAccountId === input.accountId)) {
        throw new Error('INVALID_TRANSFER_ACCOUNTS');
      }
      const updated: Transaction = {
        ...transactions[idx],
        type: input.type,
        amount: input.amount,
        accountId: input.accountId,
        toAccountId: input.type === 'transfer' ? input.toAccountId ?? null : null,
        categoryId: input.type === 'transfer' ? null : input.categoryId ?? null,
        occurredOn: input.occurredOn,
        description: input.description,
      };
      const candidate = transactions.map((t, i) => (i === idx ? updated : t));
      verifyBalances(candidate);
      transactions[idx] = updated;
      return updated;
    }) as unknown as TransactionsRouteDeps['updateTx'],
    deleteTx: (async (_userId: string, workspaceId: string, txId: string) => {
      ensureOwnership(workspaceId);
      const idx = transactions.findIndex((t) => t.id === txId && !t.deletedAt);
      if (idx === -1) throw new Error('TX_NOT_FOUND');
      transactions[idx] = { ...transactions[idx], deletedAt: new Date().toISOString() };
      return { deleted: true };
    }) as unknown as TransactionsRouteDeps['deleteTx'],
  };

  return { deps, accounts, transactions };
}

test('Transactions: create, update (PATCH), balance recalculation, and delete work atomically', async () => {
  const { deps, accounts, transactions } = createInMemoryTxDeps();

  // 1. Create expense 150,000 from SeaBank (opening 1,000,000 -> 850,000)
  const createRes = await handleTransactionsPost(
    new Request('http://localhost:3000/api/v1/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({
        workspaceId: WS_ID,
        type: 'expense',
        amount: '150000.00',
        accountId: ACC_A,
        categoryId: CAT_FOOD,
        occurredOn: '2026-12-18',
        description: 'Makan siang',
      }),
    }),
    deps
  );
  assert.equal(createRes.status, 201);
  assert.equal(calculateAccountBalances(accounts, transactions)[ACC_A], 85000000);

  // 2. PATCH update to 200,000 on DANA -> SeaBank restored to 1,000,000, DANA becomes 0
  const patchRes = await handleTransactionsPatch(
    new Request('http://localhost:3000/api/v1/transactions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({
        id: TX_1,
        workspaceId: WS_ID,
        type: 'expense',
        amount: '200000.00',
        accountId: ACC_B,
        categoryId: CAT_FOOD,
        occurredOn: '2026-12-18',
        description: 'Makan siang + kopi',
      }),
    }),
    deps
  );
  assert.equal(patchRes.status, 200);
  const balancesAfterPatch = calculateAccountBalances(accounts, transactions);
  assert.equal(balancesAfterPatch[ACC_A], 100000000);
  assert.equal(balancesAfterPatch[ACC_B], 0);

  // 3. PATCH attempting to exceed DANA balance fails 422 without corrupting existing transaction
  const overdrawRes = await handleTransactionsPatch(
    new Request('http://localhost:3000/api/v1/transactions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({
        id: TX_1,
        workspaceId: WS_ID,
        type: 'expense',
        amount: '500000.00',
        accountId: ACC_B,
        categoryId: CAT_FOOD,
        occurredOn: '2026-12-18',
        description: 'Overdraw attempt',
      }),
    }),
    deps
  );
  assert.equal(overdrawRes.status, 422);
  assert.equal(transactions[0].amount, '200000.00'); // Uncorrupted

  // 4. DELETE restores DANA balance back to 200,000
  const delRes = await handleTransactionsDelete(
    new Request(`http://localhost:3000/api/v1/transactions?id=${TX_1}&workspaceId=${WS_ID}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ok' },
    }),
    deps
  );
  assert.equal(delRes.status, 200);
  assert.equal(calculateAccountBalances(accounts, transactions)[ACC_B], 20000000);
});

test('Transactions: unauthorized update returns 401/403 and nonexistent transaction returns 404', async () => {
  const { deps } = createInMemoryTxDeps();

  // Unauthenticated PATCH -> 401
  const unauthRes = await handleTransactionsPatch(
    new Request('http://localhost:3000/api/v1/transactions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: TX_1,
        workspaceId: WS_ID,
        type: 'expense',
        amount: '10000.00',
        accountId: ACC_A,
        occurredOn: '2026-12-18',
        description: 'Hack',
      }),
    }),
    { ...deps, verifyAuth: async () => ({ status: 'missing' }) }
  );
  assert.equal(unauthRes.status, 401);

  // Another user's workspace PATCH -> 403 FORBIDDEN
  const forbiddenRes = await handleTransactionsPatch(
    new Request('http://localhost:3000/api/v1/transactions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({
        id: TX_1,
        workspaceId: OTHER_WS_ID,
        type: 'expense',
        amount: '10000.00',
        accountId: ACC_A,
        occurredOn: '2026-12-18',
        description: 'Cross-user update attempt',
      }),
    }),
    deps
  );
  assert.equal(forbiddenRes.status, 403);

  // Nonexistent transaction PATCH -> 404 NOT_FOUND
  const missingRes = await handleTransactionsPatch(
    new Request('http://localhost:3000/api/v1/transactions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({
        id: TX_MISSING,
        workspaceId: WS_ID,
        type: 'expense',
        amount: '10000.00',
        accountId: ACC_A,
        occurredOn: '2026-12-18',
        description: 'Does not exist',
      }),
    }),
    deps
  );
  assert.equal(missingRes.status, 404);
});

test('Transactions: transfer updates both accounts atomically, rejects same-account transfer, and excludes transfer from income/expense', async () => {
  const { deps, accounts, transactions } = createInMemoryTxDeps();

  // Same-account transfer rejected with 422
  const sameAccRes = await handleTransactionsPost(
    new Request('http://localhost:3000/api/v1/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({
        workspaceId: WS_ID,
        type: 'transfer',
        amount: '100000.00',
        accountId: ACC_A,
        toAccountId: ACC_A,
        occurredOn: '2026-12-18',
        description: 'Invalid self transfer',
      }),
    }),
    deps
  );
  assert.equal(sameAccRes.status, 422);

  // Valid transfer SeaBank -> DANA of 300,000
  const transferRes = await handleTransactionsPost(
    new Request('http://localhost:3000/api/v1/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({
        workspaceId: WS_ID,
        type: 'transfer',
        amount: '300000.00',
        accountId: ACC_A,
        toAccountId: ACC_B,
        occurredOn: '2026-12-18',
        description: 'Topup DANA',
      }),
    }),
    deps
  );
  assert.equal(transferRes.status, 201);

  const balances = calculateAccountBalances(accounts, transactions);
  assert.equal(balances[ACC_A], 70000000); // 1,000,000 - 300,000
  assert.equal(balances[ACC_B], 50000000); // 200,000 + 300,000

  const summary = summarizePeriodTransactions(transactions, '2026-12-01', '2026-12-31');
  assert.equal(summary.incomeCents, 0);
  assert.equal(summary.expenseCents, 0);
});

// ============================================================================
// 3. BOOTSTRAP, AUTH SESSION REFRESH & ADMIN ACCESS TESTS
// ============================================================================

test('Bootstrap: unauthenticated request returns 401 UNAUTHENTICATED with no-store and leaks zero data', async () => {
  const req = new Request('http://localhost:3000/api/v1/bootstrap');
  const res = await handleBootstrapGet(req, {
    verifyAuth: (r) => verifyBearerDetailed(r),
    loadState: async () => {
      throw new Error('Should never load user state when unauthenticated');
    },
  });

  assert.equal(res.status, 401);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const body = await res.json();
  assert.equal(body.error.code, 'UNAUTHENTICATED');
  assert.equal(body.data, undefined);
});

test('Bootstrap: authenticated user receives 200 with isolated state', async () => {
  const expectedState = createEmptyCloudState();
  expectedState.profile.email = 'alice@example.com';

  const req = new Request('http://localhost:3000/api/v1/bootstrap', {
    headers: { Authorization: 'Bearer valid-token' },
  });
  const res = await handleBootstrapGet(req, {
    verifyAuth: (r) =>
      verifyBearerDetailed(r, async (token) => {
        assert.equal(token, 'valid-token');
        return FAKE_USER_DECODED;
      }),
    loadState: async (uid, email) => {
      assert.equal(uid, 'uid-alice-123');
      assert.equal(email, 'alice@example.com');
      return expectedState;
    },
  });

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const body = await res.json();
  assert.equal(body.data.profile.email, 'alice@example.com');
  assert.equal(body.data.mode, 'cloud');
});

test('Bootstrap: expired session token returns 401 TOKEN_EXPIRED', async () => {
  const req = new Request('http://localhost:3000/api/v1/bootstrap', {
    headers: { Authorization: 'Bearer expired-token' },
  });

  const res = await handleBootstrapGet(req, {
    verifyAuth: (r) =>
      verifyBearerDetailed(r, async () => {
        const err = new Error('Token expired') as Error & { code: string };
        err.code = 'auth/id-token-expired';
        throw err;
      }),
    loadState: async () => {
      throw new Error('Should not load state on expired token');
    },
  });

  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error.code, 'TOKEN_EXPIRED');
});

test('Bootstrap client session refresh: fetchWithTokenRefresh force-refreshes token once on 401 and succeeds', async () => {
  const tokenCalls: boolean[] = [];
  const authHeaders: string[] = [];

  const res = await fetchWithTokenRefresh({
    input: '/api/v1/bootstrap',
    getToken: async (forceRefresh) => {
      tokenCalls.push(forceRefresh);
      return forceRefresh ? 'fresh-token-2' : 'stale-token-1';
    },
    fetchFn: async (_input, init) => {
      const auth = new Headers(init?.headers).get('Authorization') || '';
      authHeaders.push(auth);
      if (auth === 'Bearer stale-token-1') {
        return new Response(JSON.stringify({ error: { code: 'TOKEN_EXPIRED' } }), { status: 401 });
      }
      return new Response(JSON.stringify({ data: { ok: true } }), { status: 200 });
    },
  });

  assert.equal(res.status, 200);
  assert.deepEqual(tokenCalls, [false, true]);
  assert.deepEqual(authHeaders, ['Bearer stale-token-1', 'Bearer fresh-token-2']);

  // Persistent 401 stops after a single refresh attempt (never infinite loop)
  let persistentAttempts = 0;
  const persistent401 = await fetchWithTokenRefresh({
    input: '/api/v1/bootstrap',
    getToken: async () => 'bad-token',
    fetchFn: async () => {
      persistentAttempts += 1;
      return new Response(null, { status: 401 });
    },
  });
  assert.equal(persistent401.status, 401);
  assert.equal(persistentAttempts, 2);
});

test('Admin access: restricted strictly to kaitostoree1412@gmail.com by default', async () => {
  // Dynamically import service helper without executing DB queries
  const { isEmailAdmin, DEFAULT_ADMIN_EMAIL } = await import('../db/service.ts');
  assert.equal(DEFAULT_ADMIN_EMAIL, 'kaitostoree1412@gmail.com');
  assert.equal(isEmailAdmin('kaitostoree1412@gmail.com', ''), true);
  assert.equal(isEmailAdmin('  KAITOSTOREE1412@GMAIL.COM ', ''), true);
  assert.equal(isEmailAdmin('ralansralans9@gmail.com', ''), false);
  assert.equal(isEmailAdmin('random.user@gmail.com', ''), false);
  assert.equal(isEmailAdmin('custom.admin@example.com', 'custom.admin@example.com'), true);
  assert.equal(isEmailAdmin('kaitostoree1412@gmail.com', 'custom.admin@example.com'), false);
  // Unverified email must never gain superadmin access
  assert.equal(isEmailAdmin('kaitostoree1412@gmail.com', '', false), false);
});
