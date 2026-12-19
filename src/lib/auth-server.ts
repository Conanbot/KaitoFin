import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from './firebase-admin.ts';

export type BearerAuthResult =
  | { status: 'ok'; decoded: DecodedIdToken }
  | { status: 'missing' }
  | { status: 'expired' }
  | { status: 'invalid' };

export async function verifyBearerDetailed(
  req: Request,
  verifyFn: (token: string) => Promise<DecodedIdToken> = (token) => adminAuth.verifyIdToken(token)
): Promise<BearerAuthResult> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { status: 'missing' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { status: 'missing' };
  }
  try {
    const decoded = await verifyFn(token);
    return { status: 'ok', decoded };
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/id-token-expired' || code === 'auth/session-cookie-expired') {
      return { status: 'expired' };
    }
    console.error('Error verifying Firebase ID token:', code || error);
    return { status: 'invalid' };
  }
}

export async function verifyBearerRequest(req: Request): Promise<DecodedIdToken | null> {
  const result = await verifyBearerDetailed(req);
  return result.status === 'ok' ? result.decoded : null;
}
