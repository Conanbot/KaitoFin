import crypto from 'node:crypto';

export type MidtransPaymentStatus =
  | 'pending'
  | 'settlement'
  | 'deny'
  | 'cancel'
  | 'expire'
  | 'failure';

export interface MidtransConfig {
  serverKey: string;
  clientKey: string;
  isProduction: boolean;
  snapApiUrl: string;
  snapJsUrl: string;
}

export interface MidtransDiagnostics {
  hasServerKey: boolean;
  hasClientKey: boolean;
  configured: boolean;
  isProduction: boolean;
  mode: 'sandbox' | 'production';
  envDisabled: boolean;
  keyModeMismatch: boolean;
}

function isRealValue(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  return Boolean(trimmed) && !trimmed.startsWith('MY_') && !trimmed.includes('PLACEHOLDER');
}

function readMidtransEnv(): { serverKey: string; clientKey: string; isProduction: boolean } {
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';
  const serverKey = (
    process.env.MIDTRANS_SERVER_KEY ||
    (!isProduction ? process.env.MIDTRANS_SANDBOX_SERVER_KEY : '') ||
    ''
  ).trim();
  const clientKey = (
    process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ||
    process.env.MIDTRANS_CLIENT_KEY ||
    (!isProduction
      ? process.env.NEXT_PUBLIC_MIDTRANS_SANDBOX_CLIENT_KEY || process.env.MIDTRANS_SANDBOX_CLIENT_KEY
      : '') ||
    ''
  ).trim();
  return { serverKey, clientKey, isProduction };
}

export function parseSettingBoolean(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return null;
}

export function getMidtransDiagnostics(): MidtransDiagnostics {
  const { serverKey, clientKey, isProduction } = readMidtransEnv();
  const hasServerKey = isRealValue(serverKey);
  const hasClientKey = isRealValue(clientKey);
  const keyModeMismatch =
    (isProduction && hasServerKey && serverKey.startsWith('SB-')) ||
    (!isProduction && hasServerKey && !serverKey.startsWith('SB-'));

  return {
    hasServerKey,
    hasClientKey,
    configured: hasServerKey && hasClientKey,
    isProduction,
    mode: isProduction ? 'production' : 'sandbox',
    envDisabled: process.env.MIDTRANS_ENABLED === 'false',
    keyModeMismatch,
  };
}

export function resolveMidtransEnabled(
  settingsMap: Record<string, unknown>,
  diagnostics: MidtransDiagnostics = getMidtransDiagnostics()
): boolean {
  if (!diagnostics.configured) return false;

  // Explicit Admin Panel toggle in database takes precedence over legacy env defaults
  if ('midtrans_enabled' in settingsMap) {
    const parsed = parseSettingBoolean(settingsMap['midtrans_enabled']);
    if (parsed !== null) return parsed;
  }

  // Sandbox mode activates automatically once Sandbox keys are detected (unless disabled in Admin Panel)
  if (!diagnostics.isProduction) {
    return true;
  }

  // Production mode honors MIDTRANS_ENABLED=false until explicitly enabled in Admin Panel or env
  return !diagnostics.envDisabled;
}

export function isMidtransConfigured(): boolean {
  return getMidtransDiagnostics().configured;
}

export function getMidtransConfig(): MidtransConfig {
  const { serverKey, clientKey, isProduction } = readMidtransEnv();

  return {
    serverKey,
    clientKey,
    isProduction,
    snapApiUrl: isProduction
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions',
    snapJsUrl: isProduction
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js',
  };
}

export function getMidtransStatusApiUrl(orderId: string, isProduction: boolean): string {
  const base = isProduction
    ? 'https://api.midtrans.com/v2'
    : 'https://api.sandbox.midtrans.com/v2';
  return `${base}/${encodeURIComponent(orderId)}/status`;
}

export interface MidtransTransactionStatusResponse {
  status_code: string;
  transaction_status: string;
  fraud_status?: string | null;
  gross_amount: string;
  transaction_id?: string | null;
  payment_type?: string | null;
}

export async function fetchMidtransTransactionStatus(
  orderId: string,
  config?: MidtransConfig,
  fetchFn: typeof fetch = fetch
): Promise<MidtransTransactionStatusResponse | null> {
  const cfg = config ?? getMidtransConfig();
  if (!isRealValue(cfg.serverKey)) {
    return null;
  }

  const url = getMidtransStatusApiUrl(orderId, cfg.isProduction);
  const authHeader = `Basic ${Buffer.from(`${cfg.serverKey}:`).toString('base64')}`;
  const response = await fetchFn(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: authHeader,
    },
  });

  if (response.status === 404) {
    return null;
  }

  const data = (await response.json().catch(() => null)) as Partial<MidtransTransactionStatusResponse> | null;
  if (!data || data.status_code === '404' || !data.transaction_status || !data.gross_amount) {
    return null;
  }

  return {
    status_code: String(data.status_code || ''),
    transaction_status: String(data.transaction_status),
    fraud_status: data.fraud_status ?? null,
    gross_amount: String(data.gross_amount),
    transaction_id: data.transaction_id ?? null,
    payment_type: data.payment_type ?? null,
  };
}

/**
 * SHA-512(order_id + status_code + gross_amount + server_key)
 * Uses exact gross_amount string from Midtrans webhook notification.
 */
export function computeMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  serverKey: string;
}): string {
  const raw = `${params.orderId}${params.statusCode}${params.grossAmount}${params.serverKey}`;
  return crypto.createHash('sha512').update(raw, 'utf8').digest('hex');
}

export function verifyMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
  serverKey: string;
}): boolean {
  if (!params.serverKey || !params.signatureKey) return false;
  const expected = computeMidtransSignature(params);
  const received = params.signatureKey.trim().toLowerCase();
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(received, 'utf8'));
}

export function normalizeMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string | null
): MidtransPaymentStatus {
  const status = transactionStatus.trim().toLowerCase();
  const fraud = (fraudStatus || '').trim().toLowerCase();

  if (status === 'settlement') return 'settlement';
  if (status === 'capture') {
    if (!fraud || fraud === 'accept') return 'settlement';
    if (fraud === 'challenge') return 'pending';
    return 'deny';
  }
  if (status === 'pending') return 'pending';
  if (status === 'deny') return 'deny';
  if (status === 'cancel') return 'cancel';
  if (status === 'expire') return 'expire';
  return 'failure';
}

export async function requestMidtransSnapToken(
  params: {
    orderId: string;
    grossAmount: number;
    plan: 'pro_monthly' | 'pro_yearly';
    customerEmail: string;
    customerName: string;
    config?: MidtransConfig;
  },
  fetchFn: typeof fetch = fetch
): Promise<{ token: string; redirect_url?: string }> {
  const cfg = params.config ?? getMidtransConfig();
  if (!isRealValue(cfg.serverKey)) {
    throw new Error('MIDTRANS_NOT_CONFIGURED');
  }

  const amountInt = Math.round(params.grossAmount);
  if (!Number.isInteger(amountInt) || amountInt <= 0) {
    throw new Error('INVALID_AMOUNT');
  }

  const itemName =
    params.plan === 'pro_yearly' ? 'KaitoFin Pro Tahunan (12 Bulan)' : 'KaitoFin Pro Bulanan (1 Bulan)';

  const authHeader = `Basic ${Buffer.from(`${cfg.serverKey}:`).toString('base64')}`;
  const response = await fetchFn(cfg.snapApiUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: params.orderId,
        gross_amount: amountInt,
      },
      item_details: [
        {
          id: params.plan,
          price: amountInt,
          quantity: 1,
          name: itemName,
        },
      ],
      customer_details: {
        first_name: params.customerName.slice(0, 60) || 'Pengguna KaitoFin',
        email: params.customerEmail,
      },
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!response.ok || !data.token) {
    const detail = data.error_messages?.join(', ') || `HTTP ${response.status}`;
    throw new Error(`MIDTRANS_SNAP_ERROR:${detail}`);
  }

  return { token: data.token, redirect_url: data.redirect_url };
}
