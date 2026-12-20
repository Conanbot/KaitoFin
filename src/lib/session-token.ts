import { isSuperAdminEmail, type SessionPayload } from './route-access';

export const SESSION_COOKIE_NAME = 'kaitofin_session';
export const SESSION_MAX_AGE_SECONDS = 5 * 24 * 60 * 60; // 5 days

const FALLBACK_KEY_SYMBOL = Symbol.for('kaitofin.session.fallbackSecret');

function getRuntimeSecret(secretOverride?: string): string {
  if (secretOverride && secretOverride.trim()) {
    return secretOverride.trim();
  }
  const explicit = (process.env.SESSION_SECRET || '').trim();
  if (explicit) return explicit;

  const derivedParts = [
    process.env.SQL_PASSWORD,
    process.env.GEMINI_API_KEY,
    process.env.SQL_HOST,
    process.env.SQL_DB_NAME,
  ]
    .map((v) => (v || '').trim())
    .filter(Boolean);

  if (derivedParts.length > 0) {
    return `kaitofin-v1:${derivedParts.join('|')}`;
  }

  const g = globalThis as Record<symbol, string | undefined>;
  if (!g[FALLBACK_KEY_SYMBOL]) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    g[FALLBACK_KEY_SYMBOL] = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return g[FALLBACK_KEY_SYMBOL]!;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const binary = atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.digest('SHA-256', enc.encode(secret));
  return crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function signSessionToken(
  input: Omit<SessionPayload, 'exp'> & { exp?: number },
  secretOverride?: string
): Promise<string> {
  const email = input.email.trim().toLowerCase();
  const emailVerified = Boolean(input.emailVerified);
  const role: 'user' | 'superadmin' =
    input.role === 'superadmin' && isSuperAdminEmail(email, emailVerified)
      ? 'superadmin'
      : 'user';

  const payload: SessionPayload = {
    uid: input.uid,
    email,
    emailVerified,
    role,
    exp: input.exp ?? Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };

  const payloadB64 = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(getRuntimeSecret(secretOverride));
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | null | undefined,
  secretOverride?: string,
  nowEpochSeconds = Math.floor(Date.now() / 1000)
): Promise<SessionPayload | null> {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const receivedSig = base64UrlToBytes(sigB64);
  if (!receivedSig) return null;

  try {
    const key = await importHmacKey(getRuntimeSecret(secretOverride));
    const expectedBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
    const expectedSig = new Uint8Array(expectedBuf);
    if (!timingSafeEqualBytes(receivedSig, expectedSig)) {
      return null;
    }

    const payloadBytes = base64UrlToBytes(payloadB64);
    if (!payloadBytes) return null;
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as Partial<SessionPayload>;

    if (
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.email !== 'string' ||
      !parsed.email ||
      typeof parsed.emailVerified !== 'boolean' ||
      (parsed.role !== 'user' && parsed.role !== 'superadmin') ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    if (parsed.exp <= nowEpochSeconds) {
      return null;
    }

    const normalizedEmail = parsed.email.trim().toLowerCase();
    const verifiedRole: 'user' | 'superadmin' =
      parsed.role === 'superadmin' && isSuperAdminEmail(normalizedEmail, parsed.emailVerified)
        ? 'superadmin'
        : 'user';

    return {
      uid: parsed.uid,
      email: normalizedEmail,
      emailVerified: parsed.emailVerified,
      role: verifiedRole,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function buildSessionCookieHeader(
  token: string,
  maxAgeSeconds = SESSION_MAX_AGE_SECONDS
): string {
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=${maxAgeSeconds}`;
}

export function buildClearSessionCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=0`;
}
