import test from 'node:test';
import assert from 'node:assert/strict';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  computeMidtransSignature,
  getMidtransDiagnostics,
  normalizeMidtransStatus,
  resolveMidtransEnabled,
  verifyMidtransSignature,
  type MidtransConfig,
} from './midtrans.ts';
import {
  handleMidtransSnapPost,
  handleMidtransStatusGet,
  handleMidtransWebhookPost,
  type MidtransRouteDeps,
  type StoredPayment,
} from './handlers/midtrans.ts';

const TEST_CFG: MidtransConfig = {
  serverKey: 'SB-Mid-server-TESTKEY123456',
  clientKey: 'SB-Mid-client-TESTKEY123456',
  isProduction: false,
  snapApiUrl: 'https://app.sandbox.midtrans.com/snap/v1/transactions',
  snapJsUrl: 'https://app.sandbox.midtrans.com/snap/snap.js',
};

const ALICE_DECODED = {
  uid: 'uid-alice',
  email: 'alice@example.com',
  name: 'Alice',
  email_verified: true,
} as unknown as DecodedIdToken;

const BOB_DECODED = {
  uid: 'uid-bob',
  email: 'bob@example.com',
  name: 'Bob',
  email_verified: true,
} as unknown as DecodedIdToken;

function createMockMidtransDeps(overrides: Partial<MidtransRouteDeps> = {}) {
  const store: StoredPayment[] = [];
  let activations = 0;

  const deps: MidtransRouteDeps = {
    verifyAuth: async () => ({ status: 'ok', decoded: ALICE_DECODED }),
    getProfile: async (uid, email, name) => ({
      id: uid === 'uid-bob' ? 'user-bob' : 'user-alice',
      email,
      displayName: name || 'User',
    }),
    getPricingConfig: async () => ({
      planPrices: { pro_monthly: 14900, pro_yearly: 149000 },
      adminWhatsapp: '6285179564114',
      midtransEnabled: true,
      midtransConfigured: true,
      midtransMode: 'sandbox',
      midtransDiagnostics: {
        hasServerKey: true,
        hasClientKey: true,
        configured: true,
        isProduction: false,
        mode: 'sandbox',
        envDisabled: false,
        keyModeMismatch: false,
      },
      currency: 'IDR',
    }),
    isConfigured: () => true,
    getConfig: () => TEST_CFG,
    createSnapToken: async ({ orderId }) => ({
      token: `snap-token-for-${orderId}`,
      redirect_url: undefined,
    }),
    findPaymentByIdempotency: async (userId, key) =>
      store.find((p) => p.userId === userId && p.provider === `midtrans:${key}`) || null,
    findRecentPendingPayment: async (userId, plan) =>
      store.find((p) => p.userId === userId && p.plan === plan && p.status === 'pending' && p.snapToken) || null,
    findPaymentByOrderId: async (orderId) => store.find((p) => p.orderId === orderId) || null,
    listUserPayments: async (userId) => store.filter((p) => p.userId === userId),
    getUserSubscription: async () => ({
      plan: activations > 0 ? 'pro' : 'free',
      status: 'active',
      endsAt: null,
    }),
    insertPendingPayment: async (params) => {
      const created: StoredPayment = {
        id: `pay-${store.length + 1}`,
        userId: params.userId,
        orderId: params.orderId,
        plan: params.plan,
        grossAmount: params.grossAmount,
        currency: 'IDR',
        status: 'pending',
        provider: params.idempotencyKey ? `midtrans:${params.idempotencyKey}` : 'midtrans',
        snapToken: null,
        midtransTransactionId: null,
        paymentType: null,
        paidAt: null,
        createdAt: new Date().toISOString(),
      };
      store.push(created);
      return created;
    },
    saveSnapToken: async (paymentId, token) => {
      const found = store.find((p) => p.id === paymentId);
      if (found) found.snapToken = token;
    },
    applyWebhookAtomic: async ({ payment, nextStatus, transactionId, paymentType }) => {
      payment.status = nextStatus;
      payment.midtransTransactionId = transactionId;
      payment.paymentType = paymentType;
      if (nextStatus === 'settlement') {
        payment.paidAt = new Date().toISOString();
        activations += 1;
      }
    },
    ...overrides,
  };

  return { deps, store, getActivations: () => activations };
}

test('Midtrans signature verification accepts valid SHA-512 and rejects tampered amount or wrong key', () => {
  const sig = computeMidtransSignature({
    orderId: 'KF-123',
    statusCode: '200',
    grossAmount: '14900.00',
    serverKey: TEST_CFG.serverKey,
  });

  assert.equal(
    verifyMidtransSignature({
      orderId: 'KF-123',
      statusCode: '200',
      grossAmount: '14900.00',
      signatureKey: sig,
      serverKey: TEST_CFG.serverKey,
    }),
    true
  );

  // Tampered amount must fail
  assert.equal(
    verifyMidtransSignature({
      orderId: 'KF-123',
      statusCode: '200',
      grossAmount: '100.00',
      signatureKey: sig,
      serverKey: TEST_CFG.serverKey,
    }),
    false
  );

  // Wrong server key must fail
  assert.equal(
    verifyMidtransSignature({
      orderId: 'KF-123',
      statusCode: '200',
      grossAmount: '14900.00',
      signatureKey: sig,
      serverKey: 'WRONG-KEY',
    }),
    false
  );
});

test('Midtrans status normalization maps all documented lifecycle statuses', () => {
  assert.equal(normalizeMidtransStatus('settlement'), 'settlement');
  assert.equal(normalizeMidtransStatus('capture', 'accept'), 'settlement');
  assert.equal(normalizeMidtransStatus('capture', 'challenge'), 'pending');
  assert.equal(normalizeMidtransStatus('capture', 'deny'), 'deny');
  assert.equal(normalizeMidtransStatus('pending'), 'pending');
  assert.equal(normalizeMidtransStatus('deny'), 'deny');
  assert.equal(normalizeMidtransStatus('cancel'), 'cancel');
  assert.equal(normalizeMidtransStatus('expire'), 'expire');
  assert.equal(normalizeMidtransStatus('unknown_state'), 'failure');
});

test('Midtrans Snap endpoint enforces auth, disabled flag, server-side IDR pricing, and idempotency', async () => {
  const { deps, store } = createMockMidtransDeps();

  // 1. Unauthenticated -> 401
  const unauthRes = await handleMidtransSnapPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: 'pro_monthly' }),
    }),
    { ...deps, verifyAuth: async () => ({ status: 'missing' }) }
  );
  assert.equal(unauthRes.status, 401);

  // 2. Disabled flag -> 503 PAYMENT_NOT_READY
  const disabledRes = await handleMidtransSnapPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({ plan: 'pro_monthly' }),
    }),
    { ...deps, isConfigured: () => false }
  );
  assert.equal(disabledRes.status, 503);

  // 3. Rejects client-supplied price tampering via .strict() Zod schema -> 422
  const tamperRes = await handleMidtransSnapPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({ plan: 'pro_monthly', grossAmount: 1 }),
    }),
    deps
  );
  assert.equal(tamperRes.status, 422);

  // 4. Valid request creates integer IDR payment with Snap token
  const createRes = await handleMidtransSnapPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({ plan: 'pro_monthly', idempotencyKey: 'idem-snap-1' }),
    }),
    deps
  );
  assert.equal(createRes.status, 201);
  const createdJson = await createRes.json();
  assert.equal(createdJson.data.grossAmount, 14900);
  assert.equal(createdJson.data.currency, 'IDR');
  assert.ok(createdJson.data.snapToken);
  assert.equal(store.length, 1);

  // 5. Duplicate request reuses existing pending order (prevents double charge)
  const reuseRes = await handleMidtransSnapPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({ plan: 'pro_monthly', idempotencyKey: 'idem-snap-1' }),
    }),
    deps
  );
  assert.equal(reuseRes.status, 200);
  const reuseJson = await reuseRes.json();
  assert.equal(reuseJson.data.orderId, createdJson.data.orderId);
  assert.equal(reuseJson.data.reused, true);
  assert.equal(store.length, 1);
});

test('Midtrans webhook verifies signature, amount, activates Pro once on settlement, and stays idempotent', async () => {
  const { deps, store, getActivations } = createMockMidtransDeps();

  const orderId = 'KF-TEST-ORDER-1';
  store.push({
    id: 'pay-1',
    userId: 'user-alice',
    orderId,
    plan: 'pro_yearly',
    grossAmount: 149000,
    currency: 'IDR',
    status: 'pending',
    provider: 'midtrans',
    snapToken: 'tok-1',
    midtransTransactionId: null,
    paymentType: null,
    paidAt: null,
    createdAt: new Date().toISOString(),
  });

  // 1. Bad signature -> 401
  const badSigRes = await handleMidtransWebhookPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: orderId,
        status_code: '200',
        gross_amount: '149000.00',
        signature_key: 'bad-signature',
        transaction_status: 'settlement',
      }),
    }),
    deps
  );
  assert.equal(badSigRes.status, 401);
  assert.equal(getActivations(), 0);

  // 2. Amount mismatch with valid signature -> 422
  const wrongAmtSig = computeMidtransSignature({
    orderId,
    statusCode: '200',
    grossAmount: '1000.00',
    serverKey: TEST_CFG.serverKey,
  });
  const mismatchRes = await handleMidtransWebhookPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: orderId,
        status_code: '200',
        gross_amount: '1000.00',
        signature_key: wrongAmtSig,
        transaction_status: 'settlement',
      }),
    }),
    deps
  );
  assert.equal(mismatchRes.status, 422);
  assert.equal(getActivations(), 0);

  // 3. Pending notification does NOT activate Pro
  const pendingSig = computeMidtransSignature({
    orderId,
    statusCode: '201',
    grossAmount: '149000.00',
    serverKey: TEST_CFG.serverKey,
  });
  const pendingRes = await handleMidtransWebhookPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: orderId,
        status_code: '201',
        gross_amount: '149000.00',
        signature_key: pendingSig,
        transaction_status: 'pending',
      }),
    }),
    deps
  );
  assert.equal(pendingRes.status, 200);
  assert.equal(getActivations(), 0);

  // 4. Verified settlement activates Pro exactly once
  const settleSig = computeMidtransSignature({
    orderId,
    statusCode: '200',
    grossAmount: '149000.00',
    serverKey: TEST_CFG.serverKey,
  });
  const settleRes = await handleMidtransWebhookPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: orderId,
        status_code: '200',
        gross_amount: '149000.00',
        signature_key: settleSig,
        transaction_status: 'settlement',
        payment_type: 'qris',
      }),
    }),
    deps
  );
  assert.equal(settleRes.status, 200);
  assert.equal(getActivations(), 1);
  assert.equal(store[0].status, 'settlement');

  // 5. Duplicate settlement webhook is idempotent (no double activation)
  const dupRes = await handleMidtransWebhookPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: orderId,
        status_code: '200',
        gross_amount: '149000.00',
        signature_key: settleSig,
        transaction_status: 'settlement',
      }),
    }),
    deps
  );
  assert.equal(dupRes.status, 200);
  const dupJson = await dupRes.json();
  assert.equal(dupJson.data.idempotent, true);
  assert.equal(getActivations(), 1);
});

test('Midtrans status endpoint enforces multi-tenant ownership (Bob cannot view Alice order)', async () => {
  const { deps, store } = createMockMidtransDeps();
  store.push({
    id: 'pay-alice-1',
    userId: 'user-alice',
    orderId: 'KF-ALICE-ONLY',
    plan: 'pro_monthly',
    grossAmount: 14900,
    currency: 'IDR',
    status: 'settlement',
    provider: 'midtrans',
    snapToken: 'tok-alice',
    midtransTransactionId: 'mid-1',
    paymentType: 'qris',
    paidAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  });

  // Alice can read her own order
  const aliceRes = await handleMidtransStatusGet(
    new Request('http://localhost:3000/api/v1/payments/midtrans/status?orderId=KF-ALICE-ONLY', {
      headers: { Authorization: 'Bearer alice' },
    }),
    deps
  );
  assert.equal(aliceRes.status, 200);

  // Bob gets 404 trying to inspect Alice's order
  const bobRes = await handleMidtransStatusGet(
    new Request('http://localhost:3000/api/v1/payments/midtrans/status?orderId=KF-ALICE-ONLY', {
      headers: { Authorization: 'Bearer bob' },
    }),
    {
      ...deps,
      verifyAuth: async () => ({ status: 'ok', decoded: BOB_DECODED }),
    }
  );
  assert.equal(bobRes.status, 404);
});

test('Midtrans status endpoint auto-syncs pending order via server-to-server Status API and activates Pro once', async () => {
  const { deps, store, getActivations } = createMockMidtransDeps({
    fetchTransactionStatus: async (orderId) => {
      assert.equal(orderId, 'KF-SYNC-PENDING');
      return {
        status_code: '200',
        transaction_status: 'settlement',
        fraud_status: 'accept',
        gross_amount: '14900.00',
        transaction_id: 'mid-tx-99',
        payment_type: 'qris',
      };
    },
  });

  store.push({
    id: 'pay-sync-1',
    userId: 'user-alice',
    orderId: 'KF-SYNC-PENDING',
    plan: 'pro_monthly',
    grossAmount: 14900,
    currency: 'IDR',
    status: 'pending',
    provider: 'midtrans',
    snapToken: 'tok-sync',
    midtransTransactionId: null,
    paymentType: null,
    paidAt: null,
    createdAt: new Date().toISOString(),
  });

  const res = await handleMidtransStatusGet(
    new Request('http://localhost:3000/api/v1/payments/midtrans/status?orderId=KF-SYNC-PENDING', {
      headers: { Authorization: 'Bearer alice' },
    }),
    deps
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.payment.status, 'settlement');
  assert.equal(body.data.subscription.plan, 'pro');
  assert.equal(getActivations(), 1);
});

test('getMidtransDiagnostics detects sandbox fallback keys, envDisabled, and keyModeMismatch safely', () => {
  const saved = {
    MIDTRANS_SERVER_KEY: process.env.MIDTRANS_SERVER_KEY,
    NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY,
    MIDTRANS_CLIENT_KEY: process.env.MIDTRANS_CLIENT_KEY,
    MIDTRANS_SANDBOX_SERVER_KEY: process.env.MIDTRANS_SANDBOX_SERVER_KEY,
    MIDTRANS_SANDBOX_CLIENT_KEY: process.env.MIDTRANS_SANDBOX_CLIENT_KEY,
    MIDTRANS_IS_PRODUCTION: process.env.MIDTRANS_IS_PRODUCTION,
    MIDTRANS_ENABLED: process.env.MIDTRANS_ENABLED,
  };

  try {
    delete process.env.MIDTRANS_SERVER_KEY;
    delete process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY;
    delete process.env.MIDTRANS_CLIENT_KEY;
    delete process.env.MIDTRANS_IS_PRODUCTION;
    delete process.env.MIDTRANS_ENABLED;
    process.env.MIDTRANS_SANDBOX_SERVER_KEY = 'SB-Mid-server-fallback-test';
    process.env.MIDTRANS_SANDBOX_CLIENT_KEY = 'SB-Mid-client-fallback-test';

    const sandboxDiag = getMidtransDiagnostics();
    assert.equal(sandboxDiag.configured, true);
    assert.equal(sandboxDiag.hasServerKey, true);
    assert.equal(sandboxDiag.hasClientKey, true);
    assert.equal(sandboxDiag.mode, 'sandbox');
    assert.equal(sandboxDiag.envDisabled, false);
    assert.equal(sandboxDiag.keyModeMismatch, false);

    // Mismatch: sandbox mode with non-SB key + envDisabled=true
    process.env.MIDTRANS_SERVER_KEY = 'Mid-server-prod-key-mismatch';
    process.env.MIDTRANS_ENABLED = 'false';
    const mismatchDiag = getMidtransDiagnostics();
    assert.equal(mismatchDiag.keyModeMismatch, true);
    assert.equal(mismatchDiag.envDisabled, true);

    // Ensure no raw secret values ever appear on the diagnostics object
    const serialized = JSON.stringify(mismatchDiag);
    assert.equal(serialized.includes('Mid-server-prod-key-mismatch'), false);
    assert.equal(serialized.includes('SB-Mid-client-fallback-test'), false);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('resolveMidtransEnabled enables Sandbox automatically, honors Admin Panel toggle over stale env, and keeps Production safe', () => {
  const sandboxDiagEnvDisabled = {
    hasServerKey: true,
    hasClientKey: true,
    configured: true,
    isProduction: false,
    mode: 'sandbox' as const,
    envDisabled: true,
    keyModeMismatch: false,
  };
  const prodDiagEnvDisabled = {
    hasServerKey: true,
    hasClientKey: true,
    configured: true,
    isProduction: true,
    mode: 'production' as const,
    envDisabled: true,
    keyModeMismatch: false,
  };
  const unconfiguredDiag = {
    hasServerKey: false,
    hasClientKey: false,
    configured: false,
    isProduction: false,
    mode: 'sandbox' as const,
    envDisabled: false,
    keyModeMismatch: false,
  };

  // Unconfigured keys can never be enabled even if DB toggle is true
  assert.equal(resolveMidtransEnabled({ midtrans_enabled: true }, unconfiguredDiag), false);

  // Sandbox mode with configured keys works even if legacy MIDTRANS_ENABLED=false is still set
  assert.equal(resolveMidtransEnabled({}, sandboxDiagEnvDisabled), true);

  // Explicit Admin Panel toggle=false disables Sandbox immediately
  assert.equal(resolveMidtransEnabled({ midtrans_enabled: false }, sandboxDiagEnvDisabled), false);

  // Explicit Admin Panel toggle=true enables Sandbox even with legacy MIDTRANS_ENABLED=false
  assert.equal(resolveMidtransEnabled({ midtrans_enabled: true }, sandboxDiagEnvDisabled), true);

  // Production mode stays disabled when MIDTRANS_ENABLED=false and no DB override exists
  assert.equal(resolveMidtransEnabled({}, prodDiagEnvDisabled), false);

  // Production mode activates when Admin Panel explicitly turns midtrans_enabled=true
  assert.equal(resolveMidtransEnabled({ midtrans_enabled: true }, prodDiagEnvDisabled), true);

  // Production mode activates when MIDTRANS_ENABLED is not false and no DB override exists
  assert.equal(
    resolveMidtransEnabled({}, { ...prodDiagEnvDisabled, envDisabled: false }),
    true
  );
});

test('Midtrans Snap endpoint creates fresh order on forceNew and replaces expired pending orders automatically', async () => {
  const { deps, store } = createMockMidtransDeps({
    fetchTransactionStatus: async (orderId) => {
      if (orderId === 'KF-EXPIRED-1') {
        return {
          status_code: '200',
          transaction_status: 'expire',
          gross_amount: '14900.00',
        };
      }
      return null;
    },
  });

  // Seed an expired pending order in DB
  store.push({
    id: 'pay-exp-1',
    userId: 'user-alice',
    orderId: 'KF-EXPIRED-1',
    plan: 'pro_monthly',
    grossAmount: 14900,
    currency: 'IDR',
    status: 'pending',
    provider: 'midtrans',
    snapToken: 'tok-expired',
    midtransTransactionId: null,
    paymentType: 'qris',
    paidAt: null,
    createdAt: new Date().toISOString(),
  });

  // Request without forceNew sees Midtrans status=expire, marks old order expired, and mints fresh order
  const freshAfterExpire = await handleMidtransSnapPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({ plan: 'pro_monthly' }),
    }),
    deps
  );
  assert.equal(freshAfterExpire.status, 201);
  const freshJson = await freshAfterExpire.json();
  assert.notEqual(freshJson.data.orderId, 'KF-EXPIRED-1');
  assert.equal(store[0].status, 'expire');
  assert.equal(store.length, 2);

  // Request with forceNew always mints a brand-new order even while the second order is still pending
  const forcedRes = await handleMidtransSnapPost(
    new Request('http://localhost:3000/api/v1/payments/midtrans/snap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ok' },
      body: JSON.stringify({ plan: 'pro_monthly', forceNew: true }),
    }),
    deps
  );
  assert.equal(forcedRes.status, 201);
  const forcedJson = await forcedRes.json();
  assert.notEqual(forcedJson.data.orderId, freshJson.data.orderId);
  assert.equal(store.length, 3);
});

