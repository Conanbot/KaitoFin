import { GoogleGenAI } from '@google/genai';

let cachedAi: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

export function getVisionModel(): string {
  return process.env.AI_MODEL_VISION?.trim() || 'gemini-4-hydrogen';
}

export function getVisionFallbackModel(): string | null {
  const fallback = process.env.AI_MODEL_VISION_FALLBACK?.trim();
  if (!fallback || fallback === getVisionModel()) return null;
  return fallback;
}

export function getTextModel(): string {
  return process.env.AI_MODEL_TEXT?.trim() || 'gemini-4-hydrogen';
}

export function getTextFallbackModel(): string | null {
  const fallback = process.env.AI_MODEL_TEXT_FALLBACK?.trim();
  if (!fallback || fallback === getTextModel()) return null;
  return fallback;
}

export type GeminiErrorKind =
  | 'SERVICE_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'MODEL_UNAVAILABLE'
  | 'INVALID_RESPONSE'
  | 'NETWORK_ERROR'
  | 'UNKNOWN';

export interface GeminiClassifiedError {
  kind: GeminiErrorKind;
  httpStatus: number;
  retryable: boolean;
  fallbackEligible: boolean;
  retryAfterMs: number | null;
  message: string;
}

function readHeaderValue(headers: unknown, name: string): string | null {
  if (!headers) return null;
  const target = name.toLowerCase();
  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get(name) ?? (headers as Headers).get(target);
  }
  if (typeof headers === 'object') {
    for (const [key, val] of Object.entries(headers as Record<string, unknown>)) {
      if (key.toLowerCase() === target && val !== undefined && val !== null) {
        return Array.isArray(val) ? String(val[0]) : String(val);
      }
    }
  }
  return null;
}

export function parseRetryAfterMs(err: unknown, nowMs = Date.now()): number | null {
  if (!err || typeof err !== 'object') return null;
  const record = err as Record<string, unknown>;
  const response = record.response as Record<string, unknown> | undefined;

  const raw =
    readHeaderValue(record.headers, 'retry-after') ??
    readHeaderValue(response?.headers, 'retry-after') ??
    (typeof record.retryAfter === 'string' || typeof record.retryAfter === 'number'
      ? String(record.retryAfter)
      : null);

  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.round(seconds * 1000);
    }
  }

  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, parsedDate - nowMs);
  }

  return null;
}

function extractStatusCode(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const record = err as Record<string, unknown>;
  const response = record.response as Record<string, unknown> | undefined;
  const nestedError = record.error as Record<string, unknown> | undefined;

  const candidates = [
    record.status,
    record.statusCode,
    record.httpStatus,
    response?.status,
    nestedError?.code,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 100 && candidate <= 599) {
      return candidate;
    }
    if (typeof candidate === 'string' && /^\d{3}$/.test(candidate)) {
      return Number(candidate);
    }
  }

  const msg = typeof record.message === 'string' ? record.message : '';
  const match = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  if (match) return Number(match[1]);

  return null;
}

export function classifyGeminiError(err: unknown): GeminiClassifiedError {
  const status = extractStatusCode(err);
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'Gemini request failed';
  const lower = message.toLowerCase();
  const retryAfterMs = parseRetryAfterMs(err);

  if (status === 503 || lower.includes('high demand') || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      kind: 'SERVICE_UNAVAILABLE',
      httpStatus: 503,
      retryable: true,
      fallbackEligible: true,
      retryAfterMs,
      message,
    };
  }

  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('rate limit') || lower.includes('too many requests')) {
    return {
      kind: 'RATE_LIMITED',
      httpStatus: 429,
      retryable: true,
      fallbackEligible: true,
      retryAfterMs,
      message,
    };
  }

  if (status === 401 || lower.includes('unauthenticated') || lower.includes('invalid credentials')) {
    return {
      kind: 'UNAUTHORIZED',
      httpStatus: 401,
      retryable: false,
      fallbackEligible: false,
      retryAfterMs: null,
      message,
    };
  }

  if (status === 403 || lower.includes('permission_denied') || lower.includes('forbidden')) {
    return {
      kind: 'FORBIDDEN',
      httpStatus: 403,
      retryable: false,
      fallbackEligible: false,
      retryAfterMs: null,
      message,
    };
  }

  if (status === 400 || lower.includes('invalid_argument') || lower.includes('bad request') || lower.includes('api_key_invalid')) {
    return {
      kind: 'BAD_REQUEST',
      httpStatus: 400,
      retryable: false,
      fallbackEligible: false,
      retryAfterMs: null,
      message,
    };
  }

  if (status === 404 || lower.includes('not_found') || lower.includes('model not found')) {
    return {
      kind: 'MODEL_UNAVAILABLE',
      httpStatus: 503,
      retryable: false,
      fallbackEligible: true,
      retryAfterMs: null,
      message,
    };
  }

  if (status === 500 || status === 502 || status === 504 || lower.includes('timeout') || lower.includes('econnreset') || lower.includes('fetch failed')) {
    return {
      kind: 'NETWORK_ERROR',
      httpStatus: 503,
      retryable: true,
      fallbackEligible: true,
      retryAfterMs,
      message,
    };
  }

  if (err instanceof SyntaxError || lower.includes('invalid json') || lower.includes('empty gemini response')) {
    return {
      kind: 'INVALID_RESPONSE',
      httpStatus: 502,
      retryable: false,
      fallbackEligible: false,
      retryAfterMs: null,
      message,
    };
  }

  return {
    kind: 'UNKNOWN',
    httpStatus: 503,
    retryable: false,
    fallbackEligible: false,
    retryAfterMs: null,
    message,
  };
}

export function computeBackoffDelayMs(params: {
  attempt: number;
  baseDelayMs: number;
  maxDelayMs: number;
  retryAfterMs?: number | null;
  maxRetryAfterMs?: number;
  randomFn?: () => number;
}): number {
  const {
    attempt,
    baseDelayMs,
    maxDelayMs,
    retryAfterMs = null,
    maxRetryAfterMs = 8000,
    randomFn = Math.random,
  } = params;

  const exponential = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
  const jitter = Math.round(exponential * 0.25 * Math.min(1, Math.max(0, randomFn())));
  const computed = exponential + jitter;

  if (retryAfterMs !== null && retryAfterMs >= 0) {
    const cappedRetryAfter = Math.min(maxRetryAfterMs, retryAfterMs);
    return Math.max(computed, cappedRetryAfter);
  }

  return Math.min(maxRetryAfterMs, computed);
}

export interface ExecuteGeminiOptions<T> {
  primaryModel: string;
  fallbackModel?: string | null;
  invoke: (model: string) => Promise<T>;
  maxPrimaryAttempts?: number;
  maxFallbackAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxRetryAfterMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
}

export type ExecuteGeminiResult<T> =
  | {
      ok: true;
      value: T;
      modelUsed: string;
      usedFallback: boolean;
      attempts: number;
      delaysMs: number[];
    }
  | {
      ok: false;
      error: GeminiClassifiedError;
      attempts: number;
      triedFallback: boolean;
      delaysMs: number[];
    };

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function executeGeminiWithRetry<T>(
  options: ExecuteGeminiOptions<T>
): Promise<ExecuteGeminiResult<T>> {
  const {
    primaryModel,
    fallbackModel = null,
    invoke,
    maxPrimaryAttempts = 3,
    maxFallbackAttempts = 2,
    baseDelayMs = 400,
    maxDelayMs = 3000,
    maxRetryAfterMs = 8000,
    sleepFn = defaultSleep,
    randomFn = Math.random,
  } = options;

  let totalAttempts = 0;
  const delaysMs: number[] = [];

  const runModel = async (
    model: string,
    maxAttempts: number
  ): Promise<{ ok: true; value: T } | { ok: false; error: GeminiClassifiedError }> => {
    let lastError: GeminiClassifiedError | null = null;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      totalAttempts += 1;
      try {
        const value = await invoke(model);
        return { ok: true, value };
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastError = classified;
        if (!classified.retryable || attempt >= maxAttempts - 1) {
          return { ok: false, error: classified };
        }
        const delayMs = computeBackoffDelayMs({
          attempt,
          baseDelayMs,
          maxDelayMs,
          retryAfterMs: classified.retryAfterMs,
          maxRetryAfterMs,
          randomFn,
        });
        delaysMs.push(delayMs);
        await sleepFn(delayMs);
      }
    }
    return {
      ok: false,
      error: lastError ?? {
        kind: 'UNKNOWN',
        httpStatus: 503,
        retryable: false,
        fallbackEligible: false,
        retryAfterMs: null,
        message: 'Gemini request failed',
      },
    };
  };

  const primaryRes = await runModel(primaryModel, Math.max(1, maxPrimaryAttempts));
  if (primaryRes.ok) {
    return {
      ok: true,
      value: primaryRes.value,
      modelUsed: primaryModel,
      usedFallback: false,
      attempts: totalAttempts,
      delaysMs,
    };
  }

  const normalizedFallback = fallbackModel?.trim() || null;
  if (
    primaryRes.error.fallbackEligible &&
    normalizedFallback &&
    normalizedFallback !== primaryModel
  ) {
    const fallbackRes = await runModel(normalizedFallback, Math.max(1, maxFallbackAttempts));
    if (fallbackRes.ok) {
      return {
        ok: true,
        value: fallbackRes.value,
        modelUsed: normalizedFallback,
        usedFallback: true,
        attempts: totalAttempts,
        delaysMs,
      };
    }
    return {
      ok: false,
      error: fallbackRes.error,
      attempts: totalAttempts,
      triedFallback: true,
      delaysMs,
    };
  }

  return {
    ok: false,
    error: primaryRes.error,
    attempts: totalAttempts,
    triedFallback: false,
    delaysMs,
  };
}

export function buildUserFacingAiError(err: GeminiClassifiedError): {
  status: number;
  code: string;
  message: string;
  retryable: boolean;
  retryAfterSeconds: number | null;
} {
  const retryAfterSeconds =
    err.retryAfterMs !== null ? Math.max(1, Math.ceil(err.retryAfterMs / 1000)) : null;

  switch (err.kind) {
    case 'SERVICE_UNAVAILABLE':
    case 'MODEL_UNAVAILABLE':
    case 'NETWORK_ERROR':
      return {
        status: 503,
        code: 'AI_UNAVAILABLE',
        message:
          'AI sedang sibuk. Transaksimu belum disimpan. Silakan coba lagi atau lanjutkan dengan input manual.',
        retryable: true,
        retryAfterSeconds,
      };
    case 'RATE_LIMITED':
      return {
        status: 429,
        code: 'AI_RATE_LIMITED',
        message:
          'AI sedang sibuk menerima banyak permintaan. Transaksimu belum disimpan. Silakan coba lagi sebentar lagi atau lanjutkan dengan input manual.',
        retryable: true,
        retryAfterSeconds,
      };
    case 'UNAUTHORIZED':
      return {
        status: 502,
        code: 'AI_AUTH_ERROR',
        message:
          'Layanan AI sedang tidak tersedia karena konfigurasi server. Transaksimu belum disimpan. Silakan lanjutkan dengan input manual.',
        retryable: false,
        retryAfterSeconds: null,
      };
    case 'FORBIDDEN':
      return {
        status: 502,
        code: 'AI_FORBIDDEN',
        message:
          'Akses ke layanan AI sedang dibatasi oleh server. Transaksimu belum disimpan. Silakan lanjutkan dengan input manual.',
        retryable: false,
        retryAfterSeconds: null,
      };
    case 'BAD_REQUEST':
      return {
        status: 422,
        code: 'AI_BAD_REQUEST',
        message:
          'Input tidak dapat diproses oleh AI. Transaksimu belum disimpan. Periksa kembali input atau lanjutkan dengan input manual.',
        retryable: false,
        retryAfterSeconds: null,
      };
    case 'INVALID_RESPONSE':
      return {
        status: 502,
        code: 'AI_INVALID_RESPONSE',
        message:
          'Hasil bacaan AI belum valid. Transaksimu belum disimpan. Silakan coba lagi atau lanjutkan dengan input manual.',
        retryable: true,
        retryAfterSeconds: null,
      };
    default:
      return {
        status: 503,
        code: 'AI_UNAVAILABLE',
        message:
          'AI sedang sibuk. Transaksimu belum disimpan. Silakan coba lagi atau lanjutkan dengan input manual.',
        retryable: true,
        retryAfterSeconds,
      };
  }
}
