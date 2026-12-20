import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRoute,
  evaluateRouteAccess,
  isSuperAdminEmail,
  isSuperAdminSession,
  sanitizeRedirectPath,
  SUPERADMIN_EMAIL,
  type SessionPayload,
} from './route-access';
import { signSessionToken, verifySessionToken } from './session-token';

const TEST_SECRET = 'unit-test-only-hmac-key-do-not-use-in-prod';

const REGULAR_USER_SESSION: SessionPayload = {
  uid: 'user-123',
  email: 'pengguna@example.com',
  emailVerified: true,
  role: 'user',
  exp: Math.floor(Date.now() / 1000) + 3600,
};

const SUPERADMIN_SESSION: SessionPayload = {
  uid: 'admin-001',
  email: SUPERADMIN_EMAIL,
  emailVerified: true,
  role: 'superadmin',
  exp: Math.floor(Date.now() / 1000) + 3600,
};

describe('KaitoFin Route Classification & Access Control', () => {
  it('classifies all public, auth, protected, payment, and admin routes accurately', () => {
    const publicPaths = [
      '/',
      '/product',
      '/layanan',
      '/pricing',
      '/terms',
      '/refund-policy',
      '/privacy-policy',
      '/contact',
      '/sitemap.xml',
      '/robots.txt',
    ];
    for (const path of publicPaths) {
      assert.equal(classifyRoute(path), 'public', `Expected ${path} to be public`);
    }

    assert.equal(classifyRoute('/login'), 'auth');
    assert.equal(classifyRoute('/register'), 'auth');

    const protectedPaths = [
      '/dashboard',
      '/transactions',
      '/assets',
      '/categories',
      '/investments',
      '/business',
      '/settings',
      '/checkout',
      '/payment/status',
    ];
    for (const path of protectedPaths) {
      assert.equal(classifyRoute(path), 'protected', `Expected ${path} to be protected`);
    }

    assert.equal(classifyRoute('/admin'), 'admin');
    assert.equal(classifyRoute('/admin/users'), 'admin');
    assert.equal(classifyRoute('/admin/settings/pricing'), 'admin');
  });

  it('allows logged-out visitors on all public & auth routes and blocks all protected/payment/admin routes', () => {
    for (const path of ['/', '/product', '/pricing', '/terms', '/refund-policy', '/privacy-policy', '/contact', '/login', '/register']) {
      const decision = evaluateRouteAccess({ pathname: path, session: null });
      assert.equal(decision.action, 'allow', `Logged-out visitor should access ${path}`);
      assert.equal(decision.noindex, false);
    }

    const blockedPaths = [
      '/dashboard',
      '/transactions',
      '/assets',
      '/categories',
      '/investments',
      '/business',
      '/settings',
      '/checkout',
      '/payment/status',
      '/admin',
      '/admin/logs',
    ];
    for (const path of blockedPaths) {
      const decision = evaluateRouteAccess({ pathname: path, session: null });
      assert.equal(decision.action, 'redirect', `Logged-out visitor must be redirected from ${path}`);
      assert.equal(decision.noindex, true);
      assert.equal(decision.destination, `/login?next=${encodeURIComponent(path)}`);
    }
  });

  it('allows regular logged-in users on protected/payment routes, redirects auth routes to /dashboard, and forbids /admin/*', () => {
    for (const path of ['/dashboard', '/transactions', '/assets', '/categories', '/investments', '/business', '/settings', '/checkout', '/payment/status']) {
      const decision = evaluateRouteAccess({ pathname: path, session: REGULAR_USER_SESSION });
      assert.equal(decision.action, 'allow');
      assert.equal(decision.noindex, true);
    }

    const loginDecision = evaluateRouteAccess({
      pathname: '/login',
      search: '?next=%2Fassets',
      session: REGULAR_USER_SESSION,
    });
    assert.equal(loginDecision.action, 'redirect');
    assert.equal(loginDecision.destination, '/assets');

    const registerDecision = evaluateRouteAccess({
      pathname: '/register',
      session: REGULAR_USER_SESSION,
    });
    assert.equal(registerDecision.action, 'redirect');
    assert.equal(registerDecision.destination, '/dashboard');

    const adminDecision = evaluateRouteAccess({
      pathname: '/admin',
      session: REGULAR_USER_SESSION,
    });
    assert.equal(adminDecision.action, 'redirect');
    assert.equal(adminDecision.destination, '/dashboard?error=forbidden_admin');
  });

  it('grants /admin/* strictly to verified kaitostoree1412@gmail.com with superadmin role', () => {
    assert.equal(isSuperAdminEmail(SUPERADMIN_EMAIL, true), true);
    assert.equal(isSuperAdminEmail(SUPERADMIN_EMAIL, false), false);
    assert.equal(isSuperAdminEmail('other@gmail.com', true), false);

    assert.equal(isSuperAdminSession(SUPERADMIN_SESSION), true);
    assert.equal(
      isSuperAdminSession({ ...SUPERADMIN_SESSION, emailVerified: false }),
      false
    );
    assert.equal(
      isSuperAdminSession({ ...REGULAR_USER_SESSION, role: 'superadmin' }),
      false
    );

    const adminAllowed = evaluateRouteAccess({
      pathname: '/admin/settings',
      session: SUPERADMIN_SESSION,
    });
    assert.equal(adminAllowed.action, 'allow');
    assert.equal(adminAllowed.noindex, true);

    const unverifiedAdminDenied = evaluateRouteAccess({
      pathname: '/admin',
      session: { ...SUPERADMIN_SESSION, emailVerified: false },
    });
    assert.equal(unverifiedAdminDenied.action, 'redirect');
    assert.equal(unverifiedAdminDenied.destination, '/dashboard?error=forbidden_admin');
  });

  it('sanitizes ?next redirect paths to block open redirects', () => {
    assert.equal(sanitizeRedirectPath('/assets'), '/assets');
    assert.equal(sanitizeRedirectPath('/checkout?plan=pro_yearly'), '/checkout?plan=pro_yearly');
    assert.equal(sanitizeRedirectPath('/admin/panel'), '/admin/panel');
    assert.equal(sanitizeRedirectPath('https://evil.example/phish'), '/dashboard');
    assert.equal(sanitizeRedirectPath('//evil.example/phish'), '/dashboard');
    assert.equal(sanitizeRedirectPath('/\\evil.example'), '/dashboard');
    assert.equal(sanitizeRedirectPath('/pricing'), '/dashboard');
    assert.equal(sanitizeRedirectPath(null), '/dashboard');
  });

  it('signs and verifies HMAC session tokens, rejects tampered/expired tokens, and downgrades non-superadmin claims', async () => {
    const now = Math.floor(Date.now() / 1000);
    const validToken = await signSessionToken(
      {
        uid: 'u-1',
        email: SUPERADMIN_EMAIL,
        emailVerified: true,
        role: 'superadmin',
        exp: now + 600,
      },
      TEST_SECRET
    );
    const verified = await verifySessionToken(validToken, TEST_SECRET, now);
    assert.ok(verified);
    assert.equal(verified.role, 'superadmin');
    assert.equal(verified.email, SUPERADMIN_EMAIL);

    // Tampered token fails verification
    const tampered = `${validToken.slice(0, -4)}AAAA`;
    assert.equal(await verifySessionToken(tampered, TEST_SECRET, now), null);

    // Expired token fails verification
    assert.equal(await verifySessionToken(validToken, TEST_SECRET, now + 700), null);

    // Non-superadmin claiming superadmin role is strictly downgraded to 'user'
    const forgedRoleToken = await signSessionToken(
      {
        uid: 'u-2',
        email: 'impostor@gmail.com',
        emailVerified: true,
        role: 'superadmin',
        exp: now + 600,
      },
      TEST_SECRET
    );
    const downgraded = await verifySessionToken(forgedRoleToken, TEST_SECRET, now);
    assert.ok(downgraded);
    assert.equal(downgraded.role, 'user');
  });
});
