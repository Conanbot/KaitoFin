export const SUPERADMIN_EMAIL = 'kaitostoree1412@gmail.com';

export interface SessionPayload {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: 'user' | 'superadmin';
  exp: number;
}

export const PUBLIC_INFO_ROUTES = [
  '/',
  '/product',
  '/layanan',
  '/pricing',
  '/terms',
  '/refund-policy',
  '/privacy-policy',
  '/contact',
] as const;

export const AUTH_ROUTES = ['/login', '/register'] as const;

export const PROTECTED_ROUTE_PREFIXES = [
  '/dashboard',
  '/transactions',
  '/assets',
  '/categories',
  '/investments',
  '/business',
  '/settings',
  '/checkout',
  '/payment',
] as const;

export const ADMIN_ROUTE_PREFIX = '/admin';

export type RouteKind = 'public' | 'auth' | 'protected' | 'admin' | 'other';

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function classifyRoute(rawPathname: string): RouteKind {
  const pathname = normalizePathname(rawPathname);

  if (
    pathname === '/sitemap.xml' ||
    pathname === '/robots.txt' ||
    (PUBLIC_INFO_ROUTES as readonly string[]).includes(pathname)
  ) {
    return 'public';
  }

  if ((AUTH_ROUTES as readonly string[]).includes(pathname)) {
    return 'auth';
  }

  if (matchesPrefix(pathname, ADMIN_ROUTE_PREFIX)) {
    return 'admin';
  }

  for (const prefix of PROTECTED_ROUTE_PREFIXES) {
    if (matchesPrefix(pathname, prefix)) {
      return 'protected';
    }
  }

  return 'other';
}

export function isSuperAdminEmail(email: string, emailVerified: boolean): boolean {
  if (!emailVerified) return false;
  return email.trim().toLowerCase() === SUPERADMIN_EMAIL;
}

export function isSuperAdminSession(session: SessionPayload | null | undefined): boolean {
  if (!session) return false;
  return (
    session.role === 'superadmin' &&
    isSuperAdminEmail(session.email, session.emailVerified)
  );
}

/**
 * Only allow relative internal paths to valid protected/admin screens to prevent Open Redirects.
 */
export function sanitizeRedirectPath(
  rawNext: string | null | undefined,
  fallback = '/dashboard'
): string {
  if (!rawNext || typeof rawNext !== 'string') return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (/^\/[a-zA-Z]+:/.test(trimmed)) {
    return fallback;
  }

  const pathnameOnly = trimmed.split('?')[0].split('#')[0];
  const kind = classifyRoute(pathnameOnly);
  if (kind === 'protected' || kind === 'admin') {
    return trimmed;
  }
  return fallback;
}

export interface RouteAccessDecision {
  action: 'allow' | 'redirect';
  destination?: string;
  noindex: boolean;
}

export function evaluateRouteAccess(params: {
  pathname: string;
  search?: string;
  session: SessionPayload | null;
}): RouteAccessDecision {
  const kind = classifyRoute(params.pathname);
  const fullPath = `${params.pathname}${params.search || ''}`;

  if (kind === 'public') {
    return { action: 'allow', noindex: false };
  }

  if (kind === 'auth') {
    if (params.session) {
      const searchParams = new URLSearchParams(params.search || '');
      const nextTarget = sanitizeRedirectPath(searchParams.get('next'), '/dashboard');
      return { action: 'redirect', destination: nextTarget, noindex: false };
    }
    return { action: 'allow', noindex: false };
  }

  if (kind === 'protected') {
    if (!params.session) {
      const safeNext = sanitizeRedirectPath(fullPath, '/dashboard');
      return {
        action: 'redirect',
        destination: `/login?next=${encodeURIComponent(safeNext)}`,
        noindex: true,
      };
    }
    return { action: 'allow', noindex: true };
  }

  if (kind === 'admin') {
    if (!params.session) {
      const safeNext = sanitizeRedirectPath(fullPath, '/admin');
      return {
        action: 'redirect',
        destination: `/login?next=${encodeURIComponent(safeNext)}`,
        noindex: true,
      };
    }
    if (!isSuperAdminSession(params.session)) {
      return {
        action: 'redirect',
        destination: '/dashboard?error=forbidden_admin',
        noindex: true,
      };
    }
    return { action: 'allow', noindex: true };
  }

  return { action: 'allow', noindex: false };
}
