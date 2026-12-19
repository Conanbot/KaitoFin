'use client';

import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useKaitoFin } from './KaitoFinProvider';
import { DynamicIcon } from './icons';
import {
  buildTransactionsCsv,
  centsToDecimal,
  formatMoney,
  getPeriodDateRange,
  parseMoneyToCents,
  summarizePeriodTransactions,
} from '@/lib/finance';
import { getTodayJakarta } from '@/lib/seed-data';

export function ReportsView() {
  const { state, periodPreset, showToast } = useKaitoFin();
  const [tab, setTab] = useState<'summary' | 'categories' | 'trend'>('summary');
  const [accountFilter, setAccountFilter] = useState<string>('all');

  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;
  const today = getTodayJakarta();

  const range = useMemo(
    () => getPeriodDateRange(periodPreset, today, state.profile.monthStartDay),
    [periodPreset, today, state.profile.monthStartDay]
  );

  const wsAccounts = useMemo(
    () => state.accounts.filter((a) => a.workspaceId === wsId),
    [state.accounts, wsId]
  );
  const wsCategories = useMemo(
    () => state.categories.filter((c) => c.workspaceId === wsId),
    [state.categories, wsId]
  );
  const wsTransactions = useMemo(
    () =>
      state.transactions.filter(
        (t) =>
          t.workspaceId === wsId &&
          !t.deletedAt &&
          (accountFilter === 'all' || t.accountId === accountFilter || t.toAccountId === accountFilter)
      ),
    [state.transactions, wsId, accountFilter]
  );

  const summary = useMemo(
    () => summarizePeriodTransactions(wsTransactions, range.start, range.end),
    [wsTransactions, range.start, range.end]
  );

  const categoryRows = useMemo(() => {
    const catMap = Object.fromEntries(wsCategories.map((c) => [c.id, c]));
    return Object.entries(summary.byExpenseCategory)
      .map(([id, cents]) => ({
        id,
        name: catMap[id]?.name || 'Lainnya',
        icon: catMap[id]?.icon || 'Tag',
        color: catMap[id]?.color || '#FFD9B8',
        cents,
        pct: summary.expenseCents > 0 ? Math.round((cents / summary.expenseCents) * 100) : 0,
      }))
      .sort((a, b) => b.cents - a.cents);
  }, [summary, wsCategories]);

  // Monthly Trend across available months
  const monthlyTrend = useMemo(() => {
    const map: Record<string, { month: string; income: number; expense: number }> = {};
    for (const tx of wsTransactions) {
      if (tx.type !== 'income' && tx.type !== 'expense') continue;
      if (tx.reimbursementStatus === 'settled') continue;
      const ym = tx.occurredOn.slice(0, 7);
      if (!map[ym]) map[ym] = { month: ym, income: 0, expense: 0 };
      const val = parseMoneyToCents(tx.amount) / 100;
      if (tx.type === 'income') map[ym].income += val;
      else map[ym].expense += val;
    }
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [wsTransactions]);

  const handleExportCsv = () => {
    const accountNames = Object.fromEntries(wsAccounts.map((a) => [a.id, a.name]));
    const categoryNames = Object.fromEntries(wsCategories.map((c) => [c.id, c.name]));
    const csv = buildTransactionsCsv(summary.filteredTransactions, accountNames, categoryNames);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kaitofin-laporan-${range.start}-sd-${range.end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Laporan CSV berhasil diunduh.');
  };

  return (
    <div className="space-y-5">
      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-2xl bg-[#F3E9D8] p-1 dark:bg-[#2A2520]">
          {[
            { id: 'summary', label: 'Ringkasan' },
            { id: 'categories', label: 'Per Kategori' },
            { id: 'trend', label: 'Tren Bulanan' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#FFFAF0] text-[#176E6E] shadow-xs dark:bg-[#1E1A16] dark:text-[#63D6D6]'
                  : 'text-[#4E443B] hover:text-[#2A231D] dark:text-[#D2C5B6]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter rekening laporan"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-xs font-semibold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F3E9D8]"
          >
            <option value="all">Semua Rekening</option>
            {wsAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-[#177373] px-4 text-xs font-semibold text-white hover:bg-[#125C5C] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Summary Tab */}
      {tab === 'summary' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
            <p className="text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
              Pemasukan ({range.label})
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#2E8558] tabular-nums dark:text-[#6FCF9B]">
              {formatMoney(centsToDecimal(summary.incomeCents), { currency, hideAmounts: hide })}
            </p>
          </div>

          <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
            <p className="text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
              Pengeluaran Bersih ({range.label})
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#B8433B] tabular-nums dark:text-[#F09A92]">
              {formatMoney(centsToDecimal(summary.expenseCents), { currency, hideAmounts: hide })}
            </p>
          </div>

          <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
            <p className="text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">Rasio Tabungan</p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#176E6E] tabular-nums dark:text-[#63D6D6]">
              {summary.incomeCents > 0
                ? `${Math.max(0, Math.round(((summary.incomeCents - summary.expenseCents) / summary.incomeCents) * 100))}%`
                : '0%'}
            </p>
            <p className="mt-1 text-[11px] text-[#5E5247] dark:text-[#D2C5B6]">
              Transfer antar rekening tidak memengaruhi rasio ini.
            </p>
          </div>
        </div>
      )}

      {/* Horizontal Category Breakdown */}
      {(tab === 'summary' || tab === 'categories') && (
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
            Pengeluaran per Kategori ({range.label})
          </h2>
          {categoryRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#5E5247] dark:text-[#D2C5B6]">
              Tidak ada pengeluaran pada periode ini.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {categoryRows.map((row) => (
                <div key={row.id}>
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#2A231D]"
                        style={{ backgroundColor: row.color }}
                      >
                        <DynamicIcon name={row.icon} className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-semibold text-[#2A231D] dark:text-[#F3E9D8]">{row.name}</span>
                      <span className="font-medium text-[#5E5247] dark:text-[#D2C5B6]">{row.pct}%</span>
                    </div>
                    <span className="font-mono font-bold text-[#2A231D] tabular-nums dark:text-[#F3E9D8]">
                      {formatMoney(centsToDecimal(row.cents), { currency, hideAmounts: hide })}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE5D5] dark:bg-[#1E1A16]">
                    <div
                      className="h-full rounded-full bg-[#C2574F]"
                      style={{ width: `${Math.max(3, row.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Trend Chart */}
      {(tab === 'summary' || tab === 'trend') && (
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
            Tren Pemasukan vs Pengeluaran
          </h2>
          {monthlyTrend.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#5E5247] dark:text-[#D2C5B6]">
              Belum ada data tren bulanan. Mulai catat transaksi untuk melihat grafik pemasukan dan pengeluaran.
            </p>
          ) : (
            <div className="mt-4 h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height={256}>
                <BarChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D7C7B2" opacity={0.6} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 12, fill: state.profile.darkMode ? '#D4C9BC' : '#4A4036' }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: state.profile.darkMode ? '#D4C9BC' : '#4A4036' }}
                    tickFormatter={(v) => formatMoney(Number(v), { compact: true, hideAmounts: hide })}
                  />
                  <Tooltip
                    formatter={(v) => formatMoney(Number(v) || 0, { currency, hideAmounts: hide })}
                    contentStyle={{
                      backgroundColor: '#2A2520',
                      border: '1px solid #4A4036',
                      borderRadius: '12px',
                      color: '#FFFAF0',
                    }}
                    itemStyle={{ color: '#FFFAF0' }}
                    labelStyle={{ color: '#FFE9A8', fontWeight: 700 }}
                  />
                  <Bar dataKey="income" name="Uang Masuk" fill="#3E9B6B" radius={[8, 8, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="expense" name="Uang Keluar" fill="#C2574F" radius={[8, 8, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
