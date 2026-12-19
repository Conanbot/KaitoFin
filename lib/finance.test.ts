import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceRecurringDate,
  buildTransactionsCsv,
  calculateAccountBalances,
  calculateNetWorth,
  canWithdrawFromAccount,
  centsToDecimal,
  computeAccountSummaryAndTimeline,
  evaluateBudgetProgress,
  evaluateNumpadExpression,
  formatMoney,
  getPeriodDateRange,
  parseMoneyToCents,
  summarizePeriodTransactions,
} from './finance';
import { parseIndonesianAmount, parseNaturalLanguageLocally } from './nl-parser';
import { validateExtractedReceipt } from './receipt-validator';
import {
  ADMIN_WHATSAPP_DEFAULT,
  createEmptyCloudState,
  formatWhatsappDisplay,
  normalizeWhatsappNumber,
} from './seed-data';
import type { Account, Investment, Liability, OtherAsset, Transaction } from './types';

function createFixtureLedger() {
  const wsId = 'ws-test-personal';
  const accounts: Account[] = [
    {
      id: 'acc-seabank',
      workspaceId: wsId,
      name: 'SeaBank',
      kind: 'bank',
      openingBalance: '2450000.00',
      allowNegative: false,
      icon: 'Landmark',
      color: '#C7EAF0',
      isActive: true,
      sortOrder: 1,
    },
    {
      id: 'acc-dana',
      workspaceId: wsId,
      name: 'DANA',
      kind: 'ewallet',
      openingBalance: '520000.00',
      allowNegative: false,
      icon: 'Smartphone',
      color: '#FFE9A8',
      isActive: true,
      sortOrder: 2,
    },
    {
      id: 'acc-tunai',
      workspaceId: wsId,
      name: 'Dompet Tunai',
      kind: 'cash',
      openingBalance: '100000.00',
      allowNegative: false,
      icon: 'Wallet',
      color: '#CDEEDD',
      isActive: true,
      sortOrder: 3,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx-1',
      workspaceId: wsId,
      type: 'income',
      amount: '2500000.00',
      accountId: 'acc-seabank',
      occurredAt: '2026-12-01T08:00:00Z',
      occurredOn: '2026-12-01',
      description: 'Gaji Bulanan',
    },
    {
      id: 'tx-2',
      workspaceId: wsId,
      type: 'income',
      amount: '850000.00',
      accountId: 'acc-seabank',
      occurredAt: '2026-12-05T08:00:00Z',
      occurredOn: '2026-12-05',
      description: 'Proyek Desain',
    },
    {
      id: 'tx-3',
      workspaceId: wsId,
      type: 'expense',
      amount: '950000.00',
      accountId: 'acc-seabank',
      categoryId: 'cat-kos',
      occurredAt: '2026-12-06T08:00:00Z',
      occurredOn: '2026-12-06',
      description: 'Bayar Kos',
    },
    {
      id: 'tx-4',
      workspaceId: wsId,
      type: 'transfer',
      amount: '300000.00',
      accountId: 'acc-seabank',
      toAccountId: 'acc-dana',
      occurredAt: '2026-12-08T08:00:00Z',
      occurredOn: '2026-12-08',
      description: 'Topup DANA',
    },
    {
      id: 'tx-5',
      workspaceId: wsId,
      type: 'expense',
      amount: '48500.00',
      accountId: 'acc-dana',
      categoryId: 'cat-belanja',
      occurredAt: '2026-12-17T10:00:00Z',
      occurredOn: '2026-12-17',
      description: 'Indomaret',
    },
    {
      id: 'tx-6',
      workspaceId: wsId,
      type: 'expense',
      amount: '250000.00',
      accountId: 'acc-seabank',
      categoryId: 'cat-cicilan',
      liabilityId: 'liab-1',
      occurredAt: '2026-12-15T09:00:00Z',
      occurredOn: '2026-12-15',
      description: 'Cicilan Laptop',
    },
  ];

  const investments: Investment[] = [
    {
      id: 'inv-1',
      workspaceId: wsId,
      name: 'Reksa Dana Pasar Uang',
      kind: 'mutual_fund',
      units: '100',
      costBasis: '2000000.00',
      currentValue: '2145000.00',
      history: [{ date: '2026-12-18', value: '2145000.00' }],
      updatedOn: '2026-12-18',
    },
    {
      id: 'inv-2',
      workspaceId: wsId,
      name: 'Emas Digital',
      kind: 'gold',
      units: '2',
      costBasis: '2100000.00',
      currentValue: '2220000.00',
      history: [{ date: '2026-12-18', value: '2220000.00' }],
      updatedOn: '2026-12-18',
    },
  ];

  const otherAssets: OtherAsset[] = [
    {
      id: 'oa-1',
      workspaceId: wsId,
      name: 'Laptop Kerja',
      currentValue: '8000000.00',
      asOf: '2026-12-18',
    },
  ];

  const liabilities: Liability[] = [
    {
      id: 'liab-1',
      workspaceId: wsId,
      name: 'Cicilan Laptop',
      kind: 'installment',
      counterparty: 'Toko Komputer',
      principal: '1500000.00',
      installmentAmount: '250000.00',
    },
  ];

  return { wsId, accounts, transactions, investments, otherAssets, liabilities };
}

test('exact integer-cent money parsing and formatting avoids float drift', () => {
  assert.equal(parseMoneyToCents('25000.00'), 2500000);
  assert.equal(parseMoneyToCents('14900.55'), 1490055);
  assert.equal(centsToDecimal(2500000 + 1490055), '39900.55');
  assert.equal(formatMoney('1250000.00'), 'Rp1.250.000');
  assert.equal(formatMoney('1250000.00', { hideAmounts: true }), 'Rp••••••');
});

test('numpad expression evaluator handles addition and subtraction safely', () => {
  assert.equal(evaluateNumpadExpression('25000+15000-5000'), 35000);
  assert.equal(evaluateNumpadExpression('18500+4000'), 22500);
  assert.equal(evaluateNumpadExpression('invalid'), 0);
});

test('derived balances, transfers, edits, and soft-delete reversal stay consistent', () => {
  const { accounts, transactions } = createFixtureLedger();

  const balancesBefore = calculateAccountBalances(accounts, transactions);
  // SeaBank: 2,450,000 + 2,500,000 + 850,000 - 950,000 - 300,000 - 250,000 = 4,300,000
  assert.equal(balancesBefore['acc-seabank'], 430000000);
  // DANA: 520,000 + 300,000 - 48,500 = 771,500
  assert.equal(balancesBefore['acc-dana'], 77150000);

  // Soft deleting tx-5 (48,500 on DANA) restores DANA balance automatically
  const afterDelete = transactions.map((t) =>
    t.id === 'tx-5' ? { ...t, deletedAt: '2026-12-18T12:00:00Z' } : t
  );
  const balancesAfter = calculateAccountBalances(accounts, afterDelete);
  assert.equal(balancesAfter['acc-dana'], 77150000 + 4850000);

  // Editing tx-5 from 48,500 on DANA to 60,000 on Dompet Tunai updates both accounts consistently
  const afterEdit = transactions.map((t) =>
    t.id === 'tx-5' ? { ...t, accountId: 'acc-tunai', amount: '60000.00' } : t
  );
  const balancesAfterEdit = calculateAccountBalances(accounts, afterEdit);
  assert.equal(balancesAfterEdit['acc-dana'], 82000000);
  assert.equal(balancesAfterEdit['acc-tunai'], 4000000);
});

test('transfers are strictly excluded from income and expense summary', () => {
  const { transactions } = createFixtureLedger();
  const summary = summarizePeriodTransactions(transactions, '2026-12-01', '2026-12-31');

  // Income: 2,500,000 + 850,000 = 3,350,000 (transfer 300,000 NOT included)
  assert.equal(summary.incomeCents, 335000000);
  // Expense: 950,000 + 48,500 + 250,000 = 1,248,500
  assert.equal(summary.expenseCents, 124850000);
});

test('negative balance is blocked when allowNegative is false', () => {
  const { accounts } = createFixtureLedger();
  const tunai = accounts.find((a) => a.id === 'acc-tunai')!;
  const res = canWithdrawFromAccount(tunai, 10000000, 15000000);
  assert.equal(res.allowed, false);
  const resAllowed = canWithdrawFromAccount({ ...tunai, allowNegative: true }, 10000000, 15000000);
  assert.equal(resAllowed.allowed, true);
});

test('Net Worth avoids double-counting investment accounts and deducts remaining liabilities', () => {
  const { wsId, accounts, transactions, investments, otherAssets, liabilities } = createFixtureLedger();
  const accountsWithInv: Account[] = [
    ...accounts,
    {
      id: 'acc-inv-dummy',
      workspaceId: wsId,
      name: 'Bibit Account',
      kind: 'investment',
      openingBalance: '9999999.00',
      allowNegative: false,
      icon: 'TrendingUp',
      color: '#CDEEDD',
      isActive: true,
      sortOrder: 99,
    },
  ];
  const nw = calculateNetWorth({
    accounts: accountsWithInv,
    transactions,
    investments,
    otherAssets,
    liabilities,
  });

  // Liability principal 1,500,000 - linked payment 250,000 = 1,250,000 remaining
  assert.equal(nw.totalLiabilitiesCents, 125000000);
  // Investments: 2,145,000 + 2,220,000 = 4,365,000 (acc-inv-dummy NOT double-counted)
  assert.equal(nw.investmentsCents, 436500000);
  assert.equal(nw.netWorthCents, nw.totalAssetsCents - nw.totalLiabilitiesCents);
});

test('custom monthStartDay=25 computes payday period range accurately', () => {
  const range = getPeriodDateRange('month', '2026-12-18', 25);
  assert.equal(range.start, '2026-11-25');
  assert.equal(range.end, '2026-12-24');

  const rangeAfterPayday = getPeriodDateRange('month', '2026-12-27', 25);
  assert.equal(rangeAfterPayday.start, '2026-12-25');
  assert.equal(rangeAfterPayday.end, '2027-01-24');
});

test('budget evaluation flags 80% warning and 100% exceeded thresholds', () => {
  const results = evaluateBudgetProgress(
    [
      { id: 'b1', workspaceId: 'w', categoryId: 'c1', amount: '100000.00', effectiveFrom: '2026-12-01', alertAtPct: 80 },
      { id: 'b2', workspaceId: 'w', categoryId: 'c2', amount: '100000.00', effectiveFrom: '2026-12-01', alertAtPct: 80 },
      { id: 'b3', workspaceId: 'w', categoryId: 'c3', amount: '100000.00', effectiveFrom: '2026-12-01', alertAtPct: 80 },
    ],
    { c1: 5000000, c2: 8500000, c3: 11000000 }
  );
  assert.equal(results[0].status, 'ok');
  assert.equal(results[1].status, 'warning');
  assert.equal(results[2].status, 'exceeded');
});

test('local Indonesian natural language parser handles rb/k/jt, relative dates, and transfers', () => {
  assert.equal(parseIndonesianAmount('25 ribu'), 25000);
  assert.equal(parseIndonesianAmount('18rb'), 18000);
  assert.equal(parseIndonesianAmount('4.5jt'), 4500000);

  const draft = parseNaturalLanguageLocally(
    'Kemarin beli kopi 18rb pakai DANA',
    ['SeaBank', 'DANA', 'Dompet Tunai'],
    ['Makanan', 'Kopi & Jajan', 'Transportasi'],
    '2026-12-18'
  );
  assert.ok(draft);
  assert.equal(draft.type, 'expense');
  assert.equal(draft.amount, 18000);
  assert.equal(draft.account_name, 'DANA');
  assert.equal(draft.category_name, 'Kopi & Jajan');
  assert.equal(draft.occurred_on, '2026-12-17');

  const transferDraft = parseNaturalLanguageLocally(
    'Transfer 200k dari SeaBank ke DANA',
    ['SeaBank', 'DANA'],
    ['Makanan'],
    '2026-12-18'
  );
  assert.ok(transferDraft);
  assert.equal(transferDraft.type, 'transfer');
  assert.equal(transferDraft.amount, 200000);
  assert.equal(transferDraft.account_name, 'SeaBank');
  assert.equal(transferDraft.to_account_name, 'DANA');
});

test('receipt validator flags mismatched items, low confidence, and duplicates without deleting valid transactions', () => {
  const { transactions } = createFixtureLedger();
  const beforeCount = transactions.length;
  const res = validateExtractedReceipt(
    {
      is_receipt: true,
      merchant_name: 'Indomaret',
      transaction_date: '2026-12-17',
      items: [{ name: 'Air', quantity: 1, unit_price: 5000, line_total: 5000 }],
      subtotal: 48500,
      tax: 0,
      discount: 0,
      total: 48500,
      confidence: 0.52,
    },
    '2026-12-18',
    transactions
  );
  assert.equal(res.valid, true);
  assert.ok(res.warnings.includes('ITEMS_TOTAL_MISMATCH'));
  assert.ok(res.warnings.includes('LOW_CONFIDENCE'));
  assert.ok(res.warnings.includes('DUPLICATE_SUSPECTED'));
  assert.ok(res.duplicateCandidate);
  // Duplicate detection must never mutate or delete existing valid transactions
  assert.equal(transactions.length, beforeCount);
});

test('recurring date advancement and CSV formula escaping work correctly', () => {
  assert.equal(advanceRecurringDate('2026-12-18', 'monthly'), '2027-01-18');
  assert.equal(advanceRecurringDate('2026-12-18', 'weekly'), '2026-12-25');
  const csv = buildTransactionsCsv(
    [
      {
        id: 't1',
        workspaceId: 'w',
        type: 'expense',
        amount: '15000.00',
        accountId: 'a1',
        occurredAt: '2026-12-18T00:00:00Z',
        occurredOn: '2026-12-18',
        description: '=SUM(A1:A2)',
      },
    ],
    { a1: 'DANA' },
    {}
  );
  assert.ok(csv.includes(`"'=SUM(A1:A2)"`));
});

test('empty cloud state starts cleanly with zero demo data and correct Admin WhatsApp 085179564114', () => {
  const emptyState = createEmptyCloudState();
  assert.equal(emptyState.mode, 'cloud');
  assert.equal(emptyState.accounts.length, 0);
  assert.equal(emptyState.categories.length, 0);
  assert.equal(emptyState.transactions.length, 0);
  assert.equal(emptyState.investments.length, 0);
  assert.equal(emptyState.otherAssets.length, 0);
  assert.equal(emptyState.liabilities.length, 0);
  assert.equal(emptyState.appSettings.admin_whatsapp, ADMIN_WHATSAPP_DEFAULT);
  assert.equal(ADMIN_WHATSAPP_DEFAULT, '6285179564114');
  assert.equal(normalizeWhatsappNumber('085179564114'), '6285179564114');
  assert.equal(normalizeWhatsappNumber('+62 851-7956-4114'), '6285179564114');
  assert.equal(formatWhatsappDisplay('6285179564114'), '0851-7956-4114');
});

test('investment transactions deduct account balance without counting as expense or income', () => {
  const { accounts, transactions } = createFixtureLedger();
  const invTx: Transaction = {
    id: 'tx-inv',
    workspaceId: 'ws-test-personal',
    type: 'investment',
    amount: '500000.00',
    accountId: 'acc-seabank',
    categoryId: 'cat-rdpu',
    occurredAt: '2026-12-18T10:00:00Z',
    occurredOn: '2026-12-18',
    description: 'Beli Reksa Dana',
  };
  const allTxs = [...transactions, invTx];
  const balances = calculateAccountBalances(accounts, allTxs);
  // SeaBank was 4,300,000 before investment -> 3,800,000 after
  assert.equal(balances['acc-seabank'], 380000000);

  const summary = summarizePeriodTransactions(allTxs, '2026-12-01', '2026-12-31');
  assert.equal(summary.incomeCents, 335000000);
  assert.equal(summary.expenseCents, 124850000);
  assert.equal(summary.investmentCents, 50000000);

  const seabankDetail = computeAccountSummaryAndTimeline(accounts[0], allTxs);
  assert.equal(seabankDetail.balanceCents, 380000000);
  assert.ok(seabankDetail.timeline.length >= 2);
});
