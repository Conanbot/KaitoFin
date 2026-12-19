import { NextResponse } from 'next/server';
import { verifyBearerDetailed, type BearerAuthResult } from '@/src/lib/auth-server.ts';
import { loadFullUserState } from '@/src/db/service.ts';
import type { KaitoFinState } from '@/lib/types';

export interface BootstrapDeps {
  verifyAuth: (req: Request) => Promise<BearerAuthResult>;
  loadState: (uid: string, email: string, name?: string, emailVerified?: boolean) => Promise<KaitoFinState>;
}

const defaultDeps: BootstrapDeps = {
  verifyAuth: (req) => verifyBearerDetailed(req),
  loadState: (uid, email, name, emailVerified) => loadFullUserState(uid, email, name, emailVerified),
};

export async function handleBootstrapGet(req: Request, deps: BootstrapDeps = defaultDeps) {
  const authResult = await deps.verifyAuth(req);
  if (authResult.status !== 'ok') {
    const code =
      authResult.status === 'expired'
        ? 'TOKEN_EXPIRED'
        : authResult.status === 'invalid'
          ? 'INVALID_TOKEN'
          : 'UNAUTHENTICATED';
    const message =
      authResult.status === 'expired'
        ? 'Sesi login telah berakhir. Memperbarui sesi...'
        : 'Silakan masuk dengan akun Google terlebih dahulu.';
    return NextResponse.json(
      { error: { code, message } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const { decoded } = authResult;
    const state = await deps.loadState(
      decoded.uid,
      decoded.email || `${decoded.uid}@kaitofin.app`,
      decoded.name,
      Boolean(decoded.email_verified)
    );
    return NextResponse.json(
      { data: state },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Bootstrap error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Gagal memuat data workspace.' } },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
