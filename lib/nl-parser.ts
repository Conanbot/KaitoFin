import type { NlDraft } from './types';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function resolveRelativeDate(text: string, todayStr: string): string {
  const lower = text.toLowerCase();
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (lower.includes('kemarin') || lower.includes('yesterday')) {
    dt.setDate(dt.getDate() - 1);
  } else if (lower.includes('lusa')) {
    dt.setDate(dt.getDate() - 2);
  }
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export function parseIndonesianAmount(text: string): number | null {
  // Matches: 25rb, 25 ribu, 25k, 4.5jt, 4,5 juta, Rp 25.000, 150000
  const suffixMatch = text.match(
    /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)\b/i
  );
  if (suffixMatch) {
    const rawNum = suffixMatch[1].replace(',', '.');
    const base = parseFloat(rawNum);
    const unit = suffixMatch[2].toLowerCase();
    if (!Number.isFinite(base) || base <= 0) return null;
    if (unit === 'jt' || unit === 'juta') return Math.round(base * 1_000_000);
    return Math.round(base * 1_000);
  }

  // Matches plain Rp25.000 or 25000
  const plainMatch = text.match(/(?:rp\.?\s*)?(\d{1,3}(?:\.\d{3})+|\d{3,9})\b/i);
  if (plainMatch) {
    const cleaned = plainMatch[1].replace(/\./g, '');
    const num = parseInt(cleaned, 10);
    if (Number.isFinite(num) && num > 0) return num;
  }

  return null;
}

const KEYWORD_CATEGORY_MAP: Array<{ keywords: string[]; categoryHints: string[] }> = [
  { keywords: ['makan', 'nasi', 'sarapan', 'lunch', 'dinner', 'warteg', 'ayam', 'bakso', 'mie', 'snack', 'jajan'], categoryHints: ['makanan', 'makan', 'food'] },
  { keywords: ['kopi', 'coffee', 'boba', 'teh', 'minum', 'cafe', 'starbucks', 'kenangan', 'fore'], categoryHints: ['kopi', 'minuman', 'makanan'] },
  { keywords: ['bensin', 'ojek', 'gojek', 'grab', 'parkir', 'tol', 'kereta', 'krl', 'bus', 'transjakarta', 'transport'], categoryHints: ['transport', 'transportasi'] },
  { keywords: ['kost', 'kos', 'listrik', 'air', 'internet', 'wifi', 'pulsa', 'kuota', 'tagihan', 'pln'], categoryHints: ['tagihan', 'kos', 'utilitas'] },
  { keywords: ['belanja', 'indomaret', 'alfamart', 'supermarket', 'sabun', 'baju', 'shopee', 'tokopedia'], categoryHints: ['belanja', 'kebutuhan'] },
  { keywords: ['nonton', 'bioskop', 'game', 'netflix', 'spotify', 'hiburan'], categoryHints: ['hiburan'] },
  { keywords: ['obat', 'dokter', 'apotek', 'kesehatan', 'vitamin'], categoryHints: ['kesehatan'] },
  { keywords: ['buku', 'kuliah', 'print', 'fotokopi', 'kursus', 'pendidikan'], categoryHints: ['pendidikan', 'kuliah'] },
  { keywords: ['gaji', 'salary', 'uang bulanan', 'kiriman', 'orang tua', 'beasiswa'], categoryHints: ['gaji', 'bulanan', 'uang saku'] },
  { keywords: ['freelance', 'proyek', 'project', 'klien', 'desain', 'honor', 'asdos', 'bonus'], categoryHints: ['freelance', 'honor', 'bonus'] },
];

/**
 * Local zero-quota regex parser for simple Indonesian finance utterances (FR-NL-04).
 * Runs BEFORE calling Gemini to save user quota!
 */
export function parseNaturalLanguageLocally(
  input: string,
  accountNames: string[],
  categoryNames: string[],
  todayStr: string
): NlDraft | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length < 4) return null;

  const amount = parseIndonesianAmount(trimmed);
  if (!amount || amount <= 0) return null;

  const lower = trimmed.toLowerCase();
  const occurredOn = resolveRelativeDate(trimmed, todayStr);

  // Detect transfer
  const isTransfer = /\b(transfer|pindah|pindahkan|topup|top up|isi saldo)\b/i.test(lower);
  const isIncome =
    !isTransfer &&
    /\b(terima|dapat|dapet|gaji|masuk|honor|bonus|uang bulanan|kiriman|beasiswa|dibayar|penjualan|omzet)\b/i.test(
      lower
    );

  // Match account names owned by user
  const matchedAccounts: Array<{ name: string; index: number }> = [];
  for (const acc of accountNames) {
    const idx = lower.indexOf(acc.toLowerCase());
    if (idx !== -1) {
      matchedAccounts.push({ name: acc, index: idx });
    }
  }
  matchedAccounts.sort((a, b) => a.index - b.index);

  let accountName: string | null = matchedAccounts[0]?.name ?? null;
  let toAccountName: string | null = null;
  if (isTransfer && matchedAccounts.length >= 2) {
    accountName = matchedAccounts[0].name;
    toAccountName = matchedAccounts[1].name;
  }

  // Match category owned by user
  let matchedCategory: string | null = null;
  for (const cat of categoryNames) {
    if (lower.includes(cat.toLowerCase())) {
      matchedCategory = cat;
      break;
    }
  }
  if (!matchedCategory && !isTransfer) {
    for (const rule of KEYWORD_CATEGORY_MAP) {
      if (rule.keywords.some((kw) => lower.includes(kw))) {
        for (const hint of rule.categoryHints) {
          const found = categoryNames.find((c) => c.toLowerCase().includes(hint));
          if (found) {
            matchedCategory = found;
            break;
          }
        }
        if (matchedCategory) break;
      }
    }
  }

  // Clean description
  let desc = trimmed
    .replace(/\b(tadi|kemarin|hari ini|barusan|lusa)\b/gi, '')
    .replace(/(?:rp\.?\s*)?\d+(?:[.,]\d+)?\s*(rb|ribu|k|jt|juta)\b/gi, '')
    .replace(/(?:rp\.?\s*)?\d{1,3}(?:\.\d{3})+\b/gi, '')
    .replace(/\b\d{4,9}\b/g, '')
    .replace(/\b(pakai|pake|via|lewat|dengan|dari|ke)\b/gi, '')
    .trim();

  for (const acc of matchedAccounts) {
    const re = new RegExp(`\\b${acc.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    desc = desc.replace(re, '').trim();
  }
  desc = desc.replace(/\s{2,}/g, ' ').trim();
  if (!desc) {
    desc = isTransfer ? 'Transfer antar rekening' : matchedCategory || 'Transaksi cepat';
  } else {
    desc = desc.charAt(0).toUpperCase() + desc.slice(1);
  }

  return {
    type: isTransfer ? 'transfer' : isIncome ? 'income' : 'expense',
    amount,
    description: desc,
    account_name: accountName,
    to_account_name: toAccountName,
    category_name: isTransfer ? null : matchedCategory,
    occurred_on: occurredOn,
    confidence: matchedCategory || isTransfer ? 0.9 : 0.78,
    source: 'local',
  };
}
