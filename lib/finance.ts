import type {
  Account,
  Budget,
  Investment,
  Liability,
  OtherAsset,
  PeriodPreset,
  RecurringFrequency,
  Transaction,
} from './types';

/**
 * Exact integer-cent monetary arithmetic to avoid floating point drift (PRD §18).
 */
export function parseMoneyToCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const raw = typeof value === 'number' ? value.toFixed(2) : String(value).trim();
  if (!raw) return 0;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  const match = cleaned.match(/^(-?)(\d+)(?:\.(\d{1,2}))?/);
  if (!match) return 0;
  const sign = match[1] === '-' ? -1 : 1;
  const whole = parseInt(match[2], 10);
  const frac = (match[3] || '').padEnd(2, '0');
  return sign * (whole * 100 + parseInt(frac, 10));
}

export function centsToDecimal(cents: number): string {
  const safe = Math.round(cents);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export function formatMoney(
  value: string | number,
  options?: {
    currency?: string;
    hideAmounts?: boolean;
    compact?: boolean;
    showSign?: boolean;
  }
): string {
  if (options?.hideAmounts) {
    return options?.currency === 'USD' ? '$••••••' : 'Rp••••••';
  }
  const cents = typeof value === 'number' && !Number.isInteger(value)
    ? Math.round(value * 100)
    : parseMoneyToCents(value);
  const absAmount = Math.abs(cents) / 100;
  const prefix = options?.currency === 'USD' ? '$' : 'Rp';
  const sign = cents < 0 ? '-' : options?.showSign && cents > 0 ? '+' : '';

  if (options?.compact) {
    if (absAmount >= 1_000_000_000) {
      return `${sign}${prefix}${(absAmount / 1_000_000_000).toFixed(1).replace('.', ',')}M`;
    }
    if (absAmount >= 1_000_000) {
      return `${sign}${prefix}${(absAmount / 1_000_000).toFixed(1).replace('.', ',')}jt`;
    }
    if (absAmount >= 1_000) {
      return `${sign}${prefix}${Math.round(absAmount / 1_000)}rb`;
    }
  }

  const whole = Math.floor(Math.abs(cents) / 100);
  const frac = Math.abs(cents) % 100;
  const formattedWhole = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (frac > 0) {
    return `${sign}${prefix}${formattedWhole},${String(frac).padStart(2, '0')}`;
  }
  return `${sign}${prefix}${formattedWhole}`;
}

/**
 * Safely evaluates simple numpad addition/subtraction expressions (FR-TX-04).
 * Never uses eval() or Function().
 */
export function evaluateNumpadExpression(expr: string): number {
  const cleaned = expr.replace(/[^0-9+.\-]/g, '');
  if (!cleaned) return 0;
  const tokens = cleaned.match(/[+-]?\d+(?:\.\d+)?/g);
  if (!tokens) return 0;
  let totalCents = 0;
  for (const token of tokens) {
    totalCents += parseMoneyToCents(token);
  }
  return Math.max(0, totalCents / 100);
}

/**
 * Derives account balances purely from opening_balance + active ledger transactions (FR-TX-07, PRD §18).
 */
export function calculateAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Record<string, number> {
  const balancesCents: Record<string, number> = {};
  for (const acc of accounts) {
    balancesCents[acc.id] = parseMoneyToCents(acc.openingBalance);
  }

  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    const amt = parseMoneyToCents(tx.amount);
    if (amt <= 0) continue;

    if (tx.type === 'income' || tx.type === 'owner_contribution') {
      if (tx.accountId in balancesCents) {
        balancesCents[tx.accountId] += amt;
      }
    } else if (tx.type === 'expense' || tx.type === 'investment' || tx.type === 'owner_withdrawal') {
      if (tx.accountId in balancesCents) {
        balancesCents[tx.accountId] -= amt;
      }
    } else if (tx.type === 'transfer') {
      if (tx.accountId in balancesCents) {
        balancesCents[tx.accountId] -= amt;
      }
      if (tx.toAccountId && tx.toAccountId in balancesCents) {
        balancesCents[tx.toAccountId] += amt;
      }
    }
  }

  return balancesCents;
}

/**
 * Validates whether an outgoing transaction or transfer respects account allowNegative constraint.
 */
export function canWithdrawFromAccount(
  account: Account,
  currentBalanceCents: number,
  amountCents: number
): { allowed: boolean; reason?: string } {
  if (amountCents <= 0) {
    return { allowed: false, reason: 'Nominal harus lebih dari 0.' };
  }
  if (!account.allowNegative && currentBalanceCents - amountCents < 0) {
    return {
      allowed: false,
      reason: `Saldo ${account.name} tidak mencukupi (tersedia ${formatMoney(centsToDecimal(currentBalanceCents))}).`,
    };
  }
  return { allowed: true };
}

/**
 * Computes remaining liability balances: principal - linked expense payments (PRD §18).
 */
export function calculateLiabilityBalances(
  liabilities: Liability[],
  transactions: Transaction[]
): Record<string, number> {
  const remaining: Record<string, number> = {};
  for (const l of liabilities) {
    remaining[l.id] = l.closedAt ? 0 : parseMoneyToCents(l.principal);
  }
  for (const tx of transactions) {
    if (tx.deletedAt || !tx.liabilityId) continue;
    if (tx.type === 'expense' && tx.liabilityId in remaining) {
      remaining[tx.liabilityId] = Math.max(0, remaining[tx.liabilityId] - parseMoneyToCents(tx.amount));
    }
  }
  return remaining;
}

/**
 * Computes Assets, Liabilities, and Net Worth WITHOUT double-counting investment accounts (FR-AL-01..03).
 */
export function calculateNetWorth(params: {
  accounts: Account[];
  transactions: Transaction[];
  investments: Investment[];
  otherAssets: OtherAsset[];
  liabilities: Liability[];
}) {
  const accountBalances = calculateAccountBalances(params.accounts, params.transactions);
  let liquidAccountsCents = 0;
  for (const acc of params.accounts) {
    if (!acc.isActive) continue;
    // Investment-type accounts are excluded here because their value comes from `investments` table (FR-AL-03)
    if (acc.kind === 'investment') continue;
    liquidAccountsCents += accountBalances[acc.id] ?? 0;
  }

  let investmentsCents = 0;
  let investmentsCostCents = 0;
  for (const inv of params.investments) {
    investmentsCents += parseMoneyToCents(inv.currentValue);
    investmentsCostCents += parseMoneyToCents(inv.costBasis);
  }

  let otherAssetsCents = 0;
  for (const asset of params.otherAssets) {
    otherAssetsCents += parseMoneyToCents(asset.currentValue);
  }

  const liabilityBalances = calculateLiabilityBalances(params.liabilities, params.transactions);
  let totalLiabilitiesCents = 0;
  for (const l of params.liabilities) {
    if (!l.closedAt) {
      totalLiabilitiesCents += liabilityBalances[l.id] ?? 0;
    }
  }

  const totalAssetsCents = liquidAccountsCents + investmentsCents + otherAssetsCents;
  const netWorthCents = totalAssetsCents - totalLiabilitiesCents;

  return {
    liquidAccountsCents,
    investmentsCents,
    investmentsCostCents,
    investmentsProfitCents: investmentsCents - investmentsCostCents,
    otherAssetsCents,
    totalAssetsCents,
    totalLiabilitiesCents,
    netWorthCents,
    accountBalances,
    liabilityBalances,
  };
}

/**
 * Computes period date range respecting user's custom monthStartDay (e.g., payday on 25th) (FR-TX-09).
 */
export function getPeriodDateRange(
  preset: PeriodPreset,
  referenceDateStr: string,
  monthStartDay = 1
): { start: string; end: string; label: string } {
  const [y, m, d] = referenceDateStr.split('-').map(Number);
  const clampedStart = Math.max(1, Math.min(28, monthStartDay));

  const pad = (n: number) => String(n).padStart(2, '0');
  const toStr = (dt: Date) =>
    `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;

  const ref = new Date(y, m - 1, d);

  if (preset === 'all') {
    return { start: '2000-01-01', end: '2099-12-31', label: 'Semua Waktu' };
  }
  if (preset === 'today') {
    return { start: referenceDateStr, end: referenceDateStr, label: 'Hari Ini' };
  }
  if (preset === 'week') {
    const dayOfWeek = ref.getDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const startDt = new Date(y, m - 1, d - diffToMonday);
    const endDt = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + 6);
    return { start: toStr(startDt), end: toStr(endDt), label: 'Minggu Ini' };
  }
  if (preset === 'year') {
    return { start: `${y}-01-01`, end: `${y}-12-31`, label: `Tahun ${y}` };
  }

  // Month / Last Month respecting monthStartDay
  let periodStartYear = y;
  let periodStartMonth = m - 1; // 0-indexed
  if (d < clampedStart) {
    periodStartMonth -= 1;
    if (periodStartMonth < 0) {
      periodStartMonth = 11;
      periodStartYear -= 1;
    }
  }

  if (preset === 'last_month') {
    periodStartMonth -= 1;
    if (periodStartMonth < 0) {
      periodStartMonth = 11;
      periodStartYear -= 1;
    }
  }

  const startDt = new Date(periodStartYear, periodStartMonth, clampedStart);
  const nextPeriodStart = new Date(periodStartYear, periodStartMonth + 1, clampedStart);
  const endDt = new Date(
    nextPeriodStart.getFullYear(),
    nextPeriodStart.getMonth(),
    nextPeriodStart.getDate() - 1
  );

  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];

  const label =
    clampedStart === 1
      ? `${monthNames[startDt.getMonth()]} ${startDt.getFullYear()}`
      : `${startDt.getDate()} ${monthNames[startDt.getMonth()]} – ${endDt.getDate()} ${monthNames[endDt.getMonth()]}`;

  return { start: toStr(startDt), end: toStr(endDt), label };
}

/**
 * Summarizes period income & expense strictly excluding transfers and owner equity moves (FR-TX-06, PRD §18).
 * Settled reimbursements are excluded from net expense.
 */
export function summarizePeriodTransactions(
  transactions: Transaction[],
  start: string,
  end: string
) {
  let incomeCents = 0;
  let expenseCents = 0;
  let investmentCents = 0;
  let ownerContributionCents = 0;
  let ownerWithdrawalCents = 0;
  const byExpenseCategory: Record<string, number> = {};
  const byIncomeCategory: Record<string, number> = {};
  const byInvestmentCategory: Record<string, number> = {};

  const filtered = transactions.filter(
    (tx) => !tx.deletedAt && tx.occurredOn >= start && tx.occurredOn <= end
  );

  for (const tx of filtered) {
    const amt = parseMoneyToCents(tx.amount);
    if (tx.type === 'income') {
      incomeCents += amt;
      if (tx.categoryId) {
        byIncomeCategory[tx.categoryId] = (byIncomeCategory[tx.categoryId] ?? 0) + amt;
      }
    } else if (tx.type === 'expense') {
      // Settled reimbursements are excluded from net expenses (FR-EX-01)
      if (tx.reimbursementStatus === 'settled') continue;
      expenseCents += amt;
      if (tx.categoryId) {
        byExpenseCategory[tx.categoryId] = (byExpenseCategory[tx.categoryId] ?? 0) + amt;
      }
    } else if (tx.type === 'investment') {
      investmentCents += amt;
      if (tx.categoryId) {
        byInvestmentCategory[tx.categoryId] = (byInvestmentCategory[tx.categoryId] ?? 0) + amt;
      }
    } else if (tx.type === 'owner_contribution') {
      ownerContributionCents += amt;
    } else if (tx.type === 'owner_withdrawal') {
      ownerWithdrawalCents += amt;
    }
    // Note: tx.type === 'transfer', 'investment', and 'owner_*' NEVER affect income or expense!
  }

  return {
    incomeCents,
    expenseCents,
    investmentCents,
    netCents: incomeCents - expenseCents,
    ownerContributionCents,
    ownerWithdrawalCents,
    byExpenseCategory,
    byIncomeCategory,
    byInvestmentCategory,
    filteredTransactions: filtered,
  };
}

/**
 * Computes single-account summary, inflows/outflows, and balance evolution timeline.
 */
export function computeAccountSummaryAndTimeline(
  account: Account,
  transactions: Transaction[]
): {
  balanceCents: number;
  inflowCents: number;
  outflowCents: number;
  accountTransactions: Transaction[];
  timeline: Array<{ date: string; balance: number }>;
} {
  const relevant = transactions
    .filter(
      (t) => !t.deletedAt && (t.accountId === account.id || t.toAccountId === account.id)
    )
    .sort((a, b) =>
      a.occurredOn === b.occurredOn
        ? a.occurredAt.localeCompare(b.occurredAt)
        : a.occurredOn.localeCompare(b.occurredOn)
    );

  let runningCents = parseMoneyToCents(account.openingBalance);
  let inflowCents = 0;
  let outflowCents = 0;
  const byDate: Record<string, number> = {};

  for (const tx of relevant) {
    const amt = parseMoneyToCents(tx.amount);
    if (amt <= 0) continue;

    if (tx.type === 'income' || tx.type === 'owner_contribution') {
      if (tx.accountId === account.id) {
        runningCents += amt;
        inflowCents += amt;
      }
    } else if (tx.type === 'expense' || tx.type === 'investment' || tx.type === 'owner_withdrawal') {
      if (tx.accountId === account.id) {
        runningCents -= amt;
        outflowCents += amt;
      }
    } else if (tx.type === 'transfer') {
      if (tx.accountId === account.id) {
        runningCents -= amt;
        outflowCents += amt;
      } else if (tx.toAccountId === account.id) {
        runningCents += amt;
        inflowCents += amt;
      }
    }

    byDate[tx.occurredOn] = runningCents / 100;
  }

  const timeline = Object.entries(byDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, balance]) => ({ date, balance }));

  return {
    balanceCents: runningCents,
    inflowCents,
    outflowCents,
    accountTransactions: [...relevant].reverse(),
    timeline,
  };
}

/**
 * Evaluates budget utilization and alert thresholds (80% warning, 100% exceeded) (FR-BG-01).
 */
export function evaluateBudgetProgress(
  budgets: Budget[],
  byExpenseCategory: Record<string, number>
) {
  return budgets.map((b) => {
    const limitCents = parseMoneyToCents(b.amount);
    const spentCents = byExpenseCategory[b.categoryId] ?? 0;
    const remainingCents = limitCents - spentCents;
    const pct = limitCents > 0 ? Math.round((spentCents / limitCents) * 100) : 0;
    const status: 'ok' | 'warning' | 'exceeded' =
      pct >= 100 ? 'exceeded' : pct >= b.alertAtPct ? 'warning' : 'ok';
    return {
      budget: b,
      limitCents,
      spentCents,
      remainingCents,
      pct,
      status,
    };
  });
}

/**
 * Advances a recurring due date safely by its frequency (FR-RC-01).
 */
export function advanceRecurringDate(dateStr: string, frequency: RecurringFrequency): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (frequency === 'daily') dt.setDate(dt.getDate() + 1);
  else if (frequency === 'weekly') dt.setDate(dt.getDate() + 7);
  else if (frequency === 'monthly') dt.setMonth(dt.getMonth() + 1);
  else if (frequency === 'yearly') dt.setFullYear(dt.getFullYear() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

/**
 * Generates RFC-4180 compliant CSV string for transactions export (FR-EX-04).
 */
export function buildTransactionsCsv(
  transactions: Transaction[],
  accountNames: Record<string, string>,
  categoryNames: Record<string, string>
): string {
  const escapeCsv = (val: string) => {
    const safe = val.replace(/"/g, '""');
    // Prevent CSV formula injection
    const prefixed = /^[=+\-@]/.test(safe) ? `'${safe}` : safe;
    return `"${prefixed}"`;
  };

  const header = [
    'Tanggal',
    'Jenis',
    'Deskripsi',
    'Kategori',
    'Rekening',
    'Rekening Tujuan',
    'Nominal',
    'Catatan',
  ].join(',');

  const rows = transactions
    .filter((t) => !t.deletedAt)
    .map((t) =>
      [
        escapeCsv(t.occurredOn),
        escapeCsv(t.type),
        escapeCsv(t.description || ''),
        escapeCsv(t.categoryId ? categoryNames[t.categoryId] ?? '' : ''),
        escapeCsv(accountNames[t.accountId] ?? ''),
        escapeCsv(t.toAccountId ? accountNames[t.toAccountId] ?? '' : ''),
        t.amount,
        escapeCsv(t.notes || ''),
      ].join(',')
    );

  return [header, ...rows].join('\n');
}
