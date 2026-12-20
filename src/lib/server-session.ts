import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSuperAdminSession, sanitizeRedirectPath, type SessionPayload } from './route-access';
import { SESSION_COOKIE_NAME, verifySessionToken } from './session-token';

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}

export async function requireAuthenticatedSession(currentPath: string): Promise<SessionPayload> {
  const session = await getServerSession();
  if (!session) {
    const safeNext = sanitizeRedirectPath(currentPath, '/dashboard');
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }
  return session;
}

export async function requireSuperAdminSession(currentPath = '/admin'): Promise<SessionPayload> {
  const session = await getServerSession();
  if (!session) {
    const safeNext = sanitizeRedirectPath(currentPath, '/admin');
    redirect(`/login?next=${encodeURIComponent(safeNext)}`);
  }
  if (!isSuperAdminSession(session)) {
    redirect('/dashboard?error=forbidden_admin');
  }
  return session;
}
