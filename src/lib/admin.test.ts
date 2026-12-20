import test from 'node:test';
import assert from 'node:assert/strict';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  handleAdminManagePost,
  handleAdminOverviewGet,
  type AdminOverviewData,
  type AdminRouteDeps,
} from './handlers/admin.ts';

const ADMIN_DECODED = {
  uid: 'uid-admin',
  email: 'kaitostoree1412@gmail.com',
  name: 'Admin',
  email_verified: true,
} as unknown as DecodedIdToken;

const USER_DECODED = {
  uid: 'uid-user',
  email: 'user@example.com',
  name: 'User',
  email_verified: true,
} as unknown as DecodedIdToken;

const USER_ID = '11111111-1111-4111-8111-111111111111';
const PAY_PENDING_ID = '22222222-2222-4222-8222-222222222222';
const PAY_SETTLED_ID = '33333333-3333-4333-8333-333333333333';

function createMockAdminDeps(isAdmin = true) {
  const actions: string[] = [];
  const sampleOverview: AdminOverviewData = {
    stats: {
      totalUsers: 2,
      activeProUsers: 1,
      totalSettledPayments: 1,
      totalRevenueIdr: 14900,
      totalAuditLogs: 3,
    },
    users: [
      {
        id: USER_ID,
        email: 'pro@example.com',
        displayName: 'Pro User',
        isAdmin: false,
        createdAt: new Date().toISOString(),
        aiUsedToday: 2,
        subscription: {
          id: 'sub-1',
          plan: 'pro',
          billingPeriod: 'monthly',
          status: 'active',
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 86400000).toISOString(),
          pricePaid: '14900.00',
          paymentRef: 'KF-1',
          source: 'midtrans',
        },
      },
    ],
    payments: [],
    auditLogs: [],
    subscriptionRequests: [],
    midtransStatus: {
      enabled: true,
      configured: true,
      mode: 'sandbox',
      hasServerKey: true,
      hasClientKey: true,
      envDisabled: false,
      keyModeMismatch: false,
    },
    schemaWarning: null,
  };

  const deps: AdminRouteDeps = {
    verifyAuth: async () => ({ status: 'ok', decoded: isAdmin ? ADMIN_DECODED : USER_DECODED }),
    getProfile: async (_uid, email) => ({
      id: isAdmin ? 'admin-id' : 'user-id',
      email,
      isAdmin,
    }),
    loadOverview: async () => sampleOverview,
    updateSubscription: async (_adminId, input) => {
      actions.push(`update:${input.userId}:${input.plan}:${input.status}`);
    },
    revokePro: async (_adminId, userId) => {
      actions.push(`revoke:${userId}`);
    },
    deleteSubscription: async (_adminId, userId) => {
      actions.push(`delete_sub:${userId}`);
    },
    syncPayment: async (_adminId, orderId) => {
      actions.push(`sync:${orderId}`);
      return { status: 'settlement', synced: true };
    },
    deletePayment: async (_adminId, paymentId) => {
      if (paymentId === PAY_SETTLED_ID) return 'settled_protected';
      actions.push(`delete_pay:${paymentId}`);
      return 'deleted';
    },
    rejectRequest: async () => true,
    deleteRequest: async () => true,
  };

  return { deps, actions };
}

test('Admin overview requires authentication (401) and admin role (403)', async () => {
  const { deps } = createMockAdminDeps(true);
  const unauthRes = await handleAdminOverviewGet(
    new Request('http://localhost:3000/api/v1/admin/overview'),
    { ...deps, verifyAuth: async () => ({ status: 'missing' }) }
  );
  assert.equal(unauthRes.status, 401);

  const nonAdmin = createMockAdminDeps(false);
  const forbiddenRes = await handleAdminOverviewGet(
    new Request('http://localhost:3000/api/v1/admin/overview', {
      headers: { Authorization: 'Bearer user' },
    }),
    nonAdmin.deps
  );
  assert.equal(forbiddenRes.status, 403);

  const okRes = await handleAdminOverviewGet(
    new Request('http://localhost:3000/api/v1/admin/overview', {
      headers: { Authorization: 'Bearer admin' },
    }),
    deps
  );
  assert.equal(okRes.status, 200);
  const body = await okRes.json();
  assert.equal(body.data.stats.activeProUsers, 1);
  assert.equal(body.data.users.length, 1);
});

test('Admin manage blocks non-admin and handles Pro edit, revoke, and payment delete protection', async () => {
  const nonAdmin = createMockAdminDeps(false);
  const forbidden = await handleAdminManagePost(
    new Request('http://localhost:3000/api/v1/admin/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user' },
      body: JSON.stringify({ action: 'subscription.revoke_pro', userId: USER_ID }),
    }),
    nonAdmin.deps
  );
  assert.equal(forbidden.status, 403);

  const { deps, actions } = createMockAdminDeps(true);

  const editRes = await handleAdminManagePost(
    new Request('http://localhost:3000/api/v1/admin/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin' },
      body: JSON.stringify({
        action: 'subscription.update',
        userId: USER_ID,
        plan: 'pro',
        billingPeriod: 'yearly',
        status: 'active',
        endsAt: '2027-12-20T23:59:59+07:00',
        paymentRef: 'GRANT-1',
      }),
    }),
    deps
  );
  assert.equal(editRes.status, 200);

  const revokeRes = await handleAdminManagePost(
    new Request('http://localhost:3000/api/v1/admin/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin' },
      body: JSON.stringify({
        action: 'subscription.revoke_pro',
        userId: USER_ID,
        reason: 'Testing revoke',
      }),
    }),
    deps
  );
  assert.equal(revokeRes.status, 200);

  // Settled payment cannot be deleted (409)
  const settledDel = await handleAdminManagePost(
    new Request('http://localhost:3000/api/v1/admin/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin' },
      body: JSON.stringify({
        action: 'payment.delete',
        paymentId: PAY_SETTLED_ID,
      }),
    }),
    deps
  );
  assert.equal(settledDel.status, 409);

  // Pending payment can be deleted (200)
  const pendingDel = await handleAdminManagePost(
    new Request('http://localhost:3000/api/v1/admin/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin' },
      body: JSON.stringify({
        action: 'payment.delete',
        paymentId: PAY_PENDING_ID,
      }),
    }),
    deps
  );
  assert.equal(pendingDel.status, 200);

  // Subscription delete resets user cleanly to Free (200)
  const deleteSubRes = await handleAdminManagePost(
    new Request('http://localhost:3000/api/v1/admin/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin' },
      body: JSON.stringify({
        action: 'subscription.delete',
        userId: USER_ID,
        reason: 'Reset tester account',
      }),
    }),
    deps
  );
  assert.equal(deleteSubRes.status, 200);

  assert.deepEqual(actions, [
    `update:${USER_ID}:pro:active`,
    `revoke:${USER_ID}`,
    `delete_pay:${PAY_PENDING_ID}`,
    `delete_sub:${USER_ID}`,
  ]);
});
