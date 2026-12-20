import { NextResponse, type NextRequest } from 'next/server';
import { evaluateRouteAccess } from '@/src/lib/route-access';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/src/lib/session-token';

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const rawCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(rawCookie);

  const decision = evaluateRouteAccess({
    pathname,
    search,
    session,
  });

  if (decision.action === 'redirect' && decision.destination) {
    const redirectUrl = new URL(decision.destination, request.url);
    const res = NextResponse.redirect(redirectUrl);
    res.headers.set('Cache-Control', 'no-store');
    if (decision.noindex) {
      res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    return res;
  }

  const res = NextResponse.next();
  if (decision.noindex) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('Cache-Control', 'private, no-store');
  }
  return res;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map)$).*)',
  ],
};
