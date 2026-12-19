import type { Category, KaitoFinState } from './types';

export const ADMIN_WHATSAPP_DEFAULT = '6285179564114';
export const ADMIN_EMAIL_DEFAULT = 'kaitostoree1412@gmail.com';
export const ADMIN_HELP_WA_MESSAGE =
  'Halo Admin KaitoFin, saya membutuhkan bantuan terkait aplikasi KaitoFin.';

export function buildAdminWhatsappUrl(
  rawNumber = ADMIN_WHATSAPP_DEFAULT,
  message = ADMIN_HELP_WA_MESSAGE
): string {
  const normalized = normalizeWhatsappNumber(rawNumber);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function getTodayJakarta(): string {
  const now = new Date();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function normalizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return ADMIN_WHATSAPP_DEFAULT;
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function formatWhatsappDisplay(raw: string): string {
  const normalized = normalizeWhatsappNumber(raw);
  const local = normalized.startsWith('62') ? `0${normalized.slice(2)}` : normalized;
  if (local.length >= 11) {
    return `${local.slice(0, 4)}-${local.slice(4, 8)}-${local.slice(8)}`;
  }
  return local;
}

export const STARTER_CATEGORY_TEMPLATES: Array<
  Pick<Category, 'kind' | 'name' | 'icon' | 'color'>
> = [
  { kind: 'expense', name: 'Makanan', icon: 'Utensils', color: '#FFD9B8' },
  { kind: 'expense', name: 'Kopi & Jajan', icon: 'Coffee', color: '#F8D3DE' },
  { kind: 'expense', name: 'Transportasi', icon: 'Bus', color: '#C7EAF0' },
  { kind: 'expense', name: 'Kos & Tagihan', icon: 'Home', color: '#FFE9A8' },
  { kind: 'expense', name: 'Belanja', icon: 'ShoppingBag', color: '#CDEEDD' },
  { kind: 'expense', name: 'Kesehatan', icon: 'HeartPulse', color: '#CDEEDD' },
  { kind: 'income', name: 'Gaji & Honor', icon: 'Briefcase', color: '#FFE9A8' },
  { kind: 'income', name: 'Uang Bulanan', icon: 'Wallet', color: '#CDEEDD' },
];

export function createEmptyCloudState(): KaitoFinState {
  const today = getTodayJakarta();
  return {
    mode: 'cloud',
    profile: {
      id: '',
      uid: '',
      email: '',
      displayName: '',
      defaultCurrency: 'IDR',
      timezone: 'Asia/Jakarta',
      monthStartDay: 1,
      weekStart: 1,
      locale: 'id-ID',
      hideAmounts: false,
      darkMode: false,
      onboardedAt: null,
      isAdmin: false,
    },
    subscription: {
      plan: 'free',
      billingPeriod: null,
      status: 'active',
      startsAt: new Date().toISOString(),
      endsAt: null,
      source: 'manual_wa',
    },
    subscriptionRequests: [],
    workspaces: [],
    activeWorkspaceId: '',
    businessProfile: null,
    accounts: [],
    categories: [],
    transactions: [],
    budgets: [],
    recurringRules: [],
    liabilities: [],
    otherAssets: [],
    investments: [],
    goals: [],
    templates: [],
    products: [],
    customers: [],
    invoices: [],
    aiQuota: {
      used: 0,
      limit: 5,
      unlimited: false,
      resetsAt: `${today}T23:59:59+07:00`,
    },
    appSettings: {
      plan_prices: { pro_monthly: 14900, pro_yearly: 149000 },
      admin_whatsapp: ADMIN_WHATSAPP_DEFAULT,
      wa_message_template:
        'Halo Admin KaitoFin, saya ingin aktivasi paket {{plan}} dengan kode {{code}} untuk akun {{email}}.',
      free_ai_daily_limit: 5,
      midtrans_enabled: false,
    },
  };
}
