import { NextResponse } from 'next/server';
import { verifyBearerDetailed } from '@/src/lib/auth-server.ts';
import { isSuperAdminEmail } from '@/src/lib/route-access.ts';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from '@/src/lib/session-token.ts';

function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return part.slice(idx + 1).trim();
    }
  }
  return null;
}

export async function GET(req: Request) {
  const rawCookie = readCookie(req.headers.get('cookie'), SESSION_COOKIE_NAME);
  const session = await verifySessionToken(rawCookie);
  if (!session) {
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return NextResponse.json(
    {
      authenticated: true,
      user: {
        uid: session.uid,
        email: session.email,
        emailVerified: session.emailVerified,
        role: session.role,
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  const authResult = await verifyBearerDetailed(req);
  if (authResult.status !== 'ok') {
    return NextResponse.json(
      {
        error: {
          code: authResult.status === 'expired' ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED',
          message: 'Autentikasi diperlukan untuk memulai sesi.',
        },
      },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const decoded = authResult.decoded;
  const email = (decoded.email || '').trim().toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  if (!email) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_ACCOUNT',
          message: 'Akun Google tidak memiliki alamat email yang valid.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const role = isSuperAdminEmail(email, emailVerified) ? 'superadmin' : 'user';
  const token = await signSessionToken({
    uid: decoded.uid,
    email,
    emailVerified,
    role,
  });

  const res = NextResponse.json(
    {
      data: {
        authenticated: true,
        email,
        emailVerified,
        role,
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  res.headers.set('Set-Cookie', buildSessionCookieHeader(token));
  return res;
}

export async function DELETE(req: Request) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const xrw = req.headers.get('x-requested-with');
  if (origin && host && !xrw) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return NextResponse.json(
          { error: { code: 'FORBIDDEN_ORIGIN', message: 'Asal permintaan tidak valid.' } },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: { code: 'FORBIDDEN_ORIGIN', message: 'Asal permintaan tidak valid.' } },
        { status: 403 }
      );
    }
  }

  const res = NextResponse.json(
    { data: { authenticated: false } },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  res.headers.set('Set-Cookie', buildClearSessionCookieHeader());
  return res;
}
