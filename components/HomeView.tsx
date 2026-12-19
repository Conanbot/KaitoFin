'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Bookmark,
  CalendarClock,
  Check,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  Repeat,
  RotateCcw,
  ScanLine,
  Search,
  Tag,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
  Waves,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useKaitoFin, type AppView } from './KaitoFinProvider';
import { DynamicIcon } from './icons';
import {
  centsToDecimal,
  formatMoney,
  getPeriodDateRange,
  summarizePeriodTransactions,
} from '@/lib/finance';
import { getTodayJakarta } from '@/lib/seed-data';
import type { PeriodPreset } from '@/lib/types';

const SHORTCUT_ITEMS: Array<{
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  bg: string;
}> = [
  { id: 'assets', label: 'Rekening', icon: Wallet, bg: '#C7EAF0' },
  { id: 'budgets', label: 'Anggaran', icon: PieChartIcon, bg: '#FFD9B8' },
  { id: 'recurring', label: 'Jadwal', icon: Repeat, bg: '#FFE9A8' },
  { id: 'investments', label: 'Investasi', icon: TrendingUp, bg: '#CDEEDD' },
  { id: 'goals', label: 'Target', icon: Target, bg: '#F8D3DE' },
  { id: 'reimburse', label: 'Reimburse', icon: RotateCcw, bg: '#C7EAF0' },
  { id: 'bookmarks', label: 'Bookmark', icon: Bookmark, bg: '#FFE9A8' },
  { id: 'categories', label: 'Kategori', icon: Tag, bg: '#FFD9B8' },
];

const PERIOD_CHIPS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'month', label: 'Bulan Ini' },
  { value: 'last_month', label: 'Bulan Lalu' },
  { value: 'week', label: 'Minggu Ini' },
  { value: 'today', label: 'Hari Ini' },
  { value: 'year', label: 'Tahun Ini' },
];

export function HomeView() {
  const {
    state,
    periodPreset,
    setPeriodPreset,
    setActiveView,
    openRecordSheet,
    deleteTransaction,
    confirmRecurring,
  } = useKaitoFin();

  const [searchQuery, setSearchQuery] = useState('');
  const [chartTab, setChartTab] = useState<'expense' | 'income'>('expense');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;
  const today = getTodayJakarta();

  const range = useMemo(
    () => getPeriodDateRange(periodPreset, today, state.profile.monthStartDay),
    [periodPreset, today, state.profile.monthStartDay]
  );

  const wsTransactions = useMemo(
    () => state.transactions.filter((t) => t.workspaceId === wsId && !t.deletedAt),
    [state.transactions, wsId]
  );

  const wsCategories = useMemo(
    () => state.categories.filter((c) => c.workspaceId === wsId),
    [state.categories, wsId]
  );

  const wsAccounts = useMemo(
    () => state.accounts.filter((a) => a.workspaceId === wsId && a.isActive),
    [state.accounts, wsId]
  );

  const dueRecurring = useMemo(
    () =>
      state.recurringRules.filter(
        (r) => r.workspaceId === wsId && r.isActive && r.nextDueOn <= today
      ),
    [state.recurringRules, wsId, today]
  );

  const summary = useMemo(
    () => summarizePeriodTransactions(wsTransactions, range.start, range.end),
    [wsTransactions, range.start, range.end]
  );

  const categoryMap = useMemo(() => {
    const m: Record<string, (typeof wsCategories)[number]> = {};
    for (const c of wsCategories) m[c.id] = c;
    return m;
  }, [wsCategories]);

  const allAccounts = state.accounts;
  const accountMap = useMemo(() => {
    const m: Record<string, (typeof allAccounts)[number]> = {};
    for (const a of allAccounts) m[a.id] = a;
    return m;
  }, [allAccounts]);

  const categoryBreakdown = useMemo(() => {
    const source = chartTab === 'expense' ? summary.byExpenseCategory : summary.byIncomeCategory;
    const total = chartTab === 'expense' ? summary.expenseCents : summary.incomeCents;
    return Object.entries(source)
      .map(([catId, cents]) => {
        const cat = categoryMap[catId];
        return {
          id: catId,
          name: cat?.name || 'Lainnya',
          icon: cat?.icon || 'Tag',
          color: cat?.color || '#C7EAF0',
          cents,
          value: cents / 100,
          pct: total > 0 ? Math.round((cents / total) * 100) : 0,
        };
      })
      .sort((a, b) => b.cents - a.cents);
  }, [chartTab, summary, categoryMap]);

  const visibleTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summary.filteredTransactions
      .filter((tx) => {
        if (selectedCategoryId && tx.categoryId !== selectedCategoryId) return false;
        if (!q) return true;
        const catName = tx.categoryId ? categoryMap[tx.categoryId]?.name.toLowerCase() || '' : '';
        const accName = accountMap[tx.accountId]?.name.toLowerCase() || '';
        return (
          tx.description.toLowerCase().includes(q) ||
          (tx.notes || '').toLowerCase().includes(q) ||
          tx.amount.includes(q) ||
          catName.includes(q) ||
          accName.includes(q)
        );
      })
      .sort((a, b) =>
        b.occurredOn === a.occurredOn
          ? b.occurredAt.localeCompare(a.occurredAt)
          : b.occurredOn.localeCompare(a.occurredOn)
      );
  }, [summary.filteredTransactions, searchQuery, selectedCategoryId, categoryMap, accountMap]);

  const groupedByDate = useMemo(() => {
    const groups: Array<{ date: string; items: typeof visibleTransactions }> = [];
    const indexMap: Record<string, number> = {};
    for (const tx of visibleTransactions) {
      if (!(tx.occurredOn in indexMap)) {
        indexMap[tx.occurredOn] = groups.length;
        groups.push({ date: tx.occurredOn, items: [] });
      }
      groups[indexMap[tx.occurredOn]].items.push(tx);
    }
    return groups;
  }, [visibleTransactions]);

  const formatDateHeading = (iso: string) => {
    if (iso === today) return 'Hari Ini';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  };

  return (
    <div className="space-y-5">
      {/* Mobile Period Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:hidden">
        {PERIOD_CHIPS.map((chip) => (
          <button
            key={chip.value}
            type="button"
            onClick={() => setPeriodPreset(chip.value)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              periodPreset === chip.value
                ? 'bg-[#1F8A8A] text-white'
                : 'bg-[#FFFAF0] text-[#4A4036] border border-[#DFD2BE] dark:bg-[#2A2520] dark:text-[#D4C9BC] dark:border-[#3E362E]'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Onboarding Banner for Clean Empty Accounts */}
      {wsAccounts.length === 0 && (
        <section className="rounded-3xl border border-[#1F8A8A]/30 bg-[#E6F4F6] p-5 dark:border-[#2C545B] dark:bg-[#192C30]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#143D3F] dark:text-[#E5F7F7]">
                Mulai atur keuangan akunmu dari nol
              </h2>
              <p className="mt-1 text-xs font-medium text-[#2A5456] dark:text-[#B9E2E2]">
                Tambahkan rekening/dompet dan kategori sesuai kebutuhanmu sebelum mencatat transaksi pertama.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveView('assets')}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1F8A8A] px-4 text-xs font-bold text-white hover:bg-[#176E6E]"
              >
                <Wallet className="h-4 w-4" />
                Tambah Rekening
              </button>
              <button
                type="button"
                onClick={() => setActiveView('categories')}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-[#1F8A8A]/40 bg-white px-4 text-xs font-bold text-[#145959] hover:bg-[#F5FBFB] dark:bg-[#223A3F] dark:text-[#8BE8E8]"
              >
                <Tag className="h-4 w-4" />
                Atur Kategori
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Due Recurring Reminder Card */}
      {dueRecurring.length > 0 && (
        <section
          aria-label="Tagihan jatuh tempo"
          className="rounded-3xl border border-[#E6C56A] bg-[#FFF8E1] p-4 dark:border-[#5C4917] dark:bg-[#332A16]"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[#6E4D00] dark:text-[#FFE9A8]">
            <CalendarClock className="h-4 w-4" />
            <span>Jadwal Jatuh Tempo ({dueRecurring.length}) — Konfirmasi sebelum dicatat</span>
          </div>
          <div className="mt-3 space-y-2">
            {dueRecurring.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FFFAF0] p-3 dark:bg-[#2A2520]"
              >
                <div>
                  <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">{rule.title}</p>
                  <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                    {formatMoney(rule.amount, { currency, hideAmounts: hide })} · Jatuh tempo {rule.nextDueOn}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => confirmRecurring(rule.id, true)}
                    className="h-9 rounded-xl border border-[#DFD2BE] px-3 text-xs font-semibold text-[#4A4036] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:text-[#D4C9BC]"
                  >
                    Lewati
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmRecurring(rule.id, false)}
                    className="flex h-9 items-center gap-1 rounded-xl bg-[#1F8A8A] px-3.5 text-xs font-semibold text-white hover:bg-[#176E6E]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Konfirmasi
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top KPI Summary Cards */}
      <section aria-label="Ringkasan periode" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 shadow-[0_4px_16px_rgba(42,35,29,0.05)] dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
              Uang Keluar · {range.label}
            </span>
            <ArrowUpRight className="h-4 w-4 text-[#B43D36] dark:text-[#F48A84]" />
          </div>
          <p
            data-testid="kpi-expenses"
            className="mt-2 font-mono text-2xl font-bold text-[#B43D36] tabular-nums sm:text-[26px] dark:text-[#F48A84]"
          >
            {formatMoney(centsToDecimal(summary.expenseCents), { currency, hideAmounts: hide })}
          </p>
        </div>

        <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 shadow-[0_4px_16px_rgba(42,35,29,0.05)] dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
              Uang Masuk · {range.label}
            </span>
            <ArrowDownLeft className="h-4 w-4 text-[#237A4B] dark:text-[#76E0A6]" />
          </div>
          <p
            data-testid="kpi-income"
            className="mt-2 font-mono text-2xl font-bold text-[#237A4B] tabular-nums sm:text-[26px] dark:text-[#76E0A6]"
          >
            {formatMoney(centsToDecimal(summary.incomeCents), { currency, hideAmounts: hide })}
          </p>
        </div>

        <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 shadow-[0_4px_16px_rgba(42,35,29,0.05)] dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
              Selisih Bersih
            </span>
            <Waves className="h-4 w-4 text-[#146E6E] dark:text-[#5CD6D6]" />
          </div>
          <p
            data-testid="kpi-net"
            className={`mt-2 font-mono text-2xl font-bold tabular-nums sm:text-[26px] ${
              summary.netCents >= 0
                ? 'text-[#146E6E] dark:text-[#5CD6D6]'
                : 'text-[#B43D36] dark:text-[#F48A84]'
            }`}
          >
            {formatMoney(centsToDecimal(summary.netCents), { currency, hideAmounts: hide, showSign: true })}
          </p>
        </div>
      </section>

      {/* Quick Shortcuts Bar */}
      <section aria-label="Pintasan cepat">
        <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8">
          {SHORTCUT_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className="flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#EDE1CE] bg-[#FFFAF0] p-2.5 transition-colors hover:border-[#1F8A8A]/40 active:scale-[0.98] dark:border-[#3A322A] dark:bg-[#2A2520]"
              >
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#2A231D]"
                  style={{ backgroundColor: item.bg }}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-[11px] font-semibold text-[#3A322B] dark:text-[#E6DACB] whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-column Desktop Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: Category Donut */}
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 lg:col-span-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Distribusi Kategori
            </h2>
            <div className="flex rounded-xl bg-[#F3E9D8] p-1 dark:bg-[#1E1A16]">
              <button
                type="button"
                onClick={() => {
                  setChartTab('expense');
                  setSelectedCategoryId(null);
                }}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  chartTab === 'expense'
                    ? 'bg-[#FFFAF0] text-[#B43D36] shadow-xs dark:bg-[#2A2520] dark:text-[#F48A84]'
                    : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                Keluar
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartTab('income');
                  setSelectedCategoryId(null);
                }}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  chartTab === 'income'
                    ? 'bg-[#FFFAF0] text-[#237A4B] shadow-xs dark:bg-[#2A2520] dark:text-[#76E0A6]'
                    : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                Masuk
              </button>
            </div>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                Belum ada catatan pada periode ini.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-4 h-48 w-full min-w-0">
                <ResponsiveContainer width="100%" height={192}>
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                      isAnimationActive={false}
                    >
                      {categoryBreakdown.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) =>
                        formatMoney(Number(val) || 0, { currency, hideAmounts: hide })
                      }
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid #4A4036',
                        backgroundColor: '#2A2520',
                        color: '#FFFAF0',
                        fontSize: 12,
                      }}
                      itemStyle={{ color: '#FFFAF0', fontWeight: 600 }}
                      labelStyle={{ color: '#FFE9A8', fontWeight: 700 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 space-y-2.5">
                {categoryBreakdown.slice(0, 5).map((item) => {
                  const active = selectedCategoryId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(active ? null : item.id)}
                      className={`w-full rounded-2xl p-2 text-left transition-colors ${
                        active
                          ? 'bg-[#1F8A8A]/12 ring-1 ring-[#1F8A8A]'
                          : 'hover:bg-[#F3E9D8]/60 dark:hover:bg-[#342E28]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#2A231D]"
                            style={{ backgroundColor: item.color }}
                          >
                            <DynamicIcon name={item.icon} className="h-3.5 w-3.5" />
                          </span>
                          <span className="truncate font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
                            {item.name}
                          </span>
                          <span className="font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                            {item.pct}%
                          </span>
                        </div>
                        <span className="font-mono font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                          {formatMoney(centsToDecimal(item.cents), { currency, hideAmounts: hide })}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE5D5] dark:bg-[#1E1A16]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(4, item.pct)}%`,
                            backgroundColor: chartTab === 'expense' ? '#B43D36' : '#237A4B',
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* RIGHT COLUMN: Search + Date-Grouped Transaction Feed */}
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 lg:col-span-7 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Riwayat Transaksi
            </h2>
            {selectedCategoryId && (
              <button
                type="button"
                onClick={() => setSelectedCategoryId(null)}
                className="text-xs font-bold text-[#146E6E] underline dark:text-[#5CD6D6]"
              >
                Reset filter: {categoryMap[selectedCategoryId]?.name}
              </button>
            )}
          </div>

          {/* Search Bar */}
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5E5247] dark:text-[#C7BCAE]" />
            <input
              type="search"
              aria-label="Cari transaksi berdasarkan catatan, kategori, atau nominal"
              placeholder="Cari catatan, kategori, rekening, atau nominal..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-11 w-full rounded-2xl border border-[#DFD2BE] bg-white pr-4 pl-10 text-sm text-[#2A231D] placeholder:text-[#6E6053] focus:border-[#1F8A8A] focus:outline-none dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6] dark:placeholder:text-[#9E9080]"
            />
          </div>

          {groupedByDate.length === 0 ? (
            <div className="my-8 flex flex-col items-center rounded-2xl bg-[#FBF3E4]/75 px-6 py-10 text-center dark:bg-[#1E1A16]/75">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1F8A8A] text-white shadow-sm">
                <Waves className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                Belum ada transaksi
              </h3>
              <p className="mt-1 max-w-sm text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                Belum ada transaksi. Mulai catat pemasukan atau pengeluaran pertamamu.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openRecordSheet({ mode: 'manual', type: 'expense' })}
                  className="flex h-11 items-center gap-1.5 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C]"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Transaksi
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('assets')}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                >
                  <Wallet className="h-4 w-4" />
                  Tambah Aset
                </button>
                <button
                  type="button"
                  onClick={() => openRecordSheet({ mode: 'scan' })}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-[#177373]/40 bg-[#C7EAF0]/70 px-4 text-xs font-bold text-[#115959] hover:bg-[#C7EAF0] dark:border-[#4FC3C3]/40 dark:bg-[#1B4249] dark:text-[#8BE8E8]"
                >
                  <ScanLine className="h-4 w-4" />
                  Scan Struk
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              {groupedByDate.map((group) => (
                <div key={group.date}>
                  <p className="mb-2 text-xs font-bold text-[#5E5247] dark:text-[#BDB0A2]">
                    {formatDateHeading(group.date)}
                  </p>
                  <div className="divide-y divide-[#F0E6D6] rounded-2xl border border-[#EFE5D5] bg-white dark:divide-[#342E28] dark:border-[#3A322A] dark:bg-[#221E1A]">
                    {group.items.map((tx) => {
                      const cat = tx.categoryId ? categoryMap[tx.categoryId] : null;
                      const acc = accountMap[tx.accountId];
                      const toAcc = tx.toAccountId ? accountMap[tx.toAccountId] : null;
                      const isTransfer = tx.type === 'transfer';
                      const isInvestment = tx.type === 'investment';
                      const isIncome = tx.type === 'income' || tx.type === 'owner_contribution';

                      return (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-[#FBF3E4]/50 dark:hover:bg-[#2A2520]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[#2A231D]"
                              style={{
                                backgroundColor: isTransfer
                                  ? '#D7E3F4'
                                  : isInvestment
                                    ? '#CDEEDD'
                                    : cat?.color || '#FFD9B8',
                              }}
                            >
                              {isTransfer ? (
                                <ArrowRightLeft className="h-4 w-4 text-[#355585]" />
                              ) : isInvestment ? (
                                <TrendingUp className="h-4 w-4 text-[#14593C]" />
                              ) : (
                                <DynamicIcon name={cat?.icon || 'Tag'} className="h-4 w-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                                {tx.description || cat?.name || 'Transaksi'}
                              </p>
                              <p className="truncate text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                                {isTransfer
                                  ? `${acc?.name || 'Rekening'} → ${toAcc?.name || 'Tujuan'}`
                                  : isInvestment
                                    ? `Investasi · ${cat?.name || 'Portofolio'} · ${acc?.name || 'Rekening'}`
                                    : `${cat?.name || 'Umum'} · ${acc?.name || 'Rekening'}`}
                                {tx.reimbursementStatus === 'pending' ? ' · Menunggu Reimburse' : ''}
                                {tx.reimbursementStatus === 'settled' ? ' · Reimburse Selesai' : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`mr-1 font-mono text-sm font-bold tabular-nums ${
                                isTransfer
                                  ? 'text-[#355585] dark:text-[#9FC0F2]'
                                  : isInvestment
                                    ? 'text-[#146E6E] dark:text-[#5CD6D6]'
                                    : isIncome
                                      ? 'text-[#237A4B] dark:text-[#76E0A6]'
                                      : 'text-[#B43D36] dark:text-[#F48A84]'
                              }`}
                            >
                              {isTransfer ? '' : isIncome ? '+' : '-'}
                              {formatMoney(tx.amount, { currency, hideAmounts: hide })}
                            </span>

                            <button
                              type="button"
                              onClick={() => openRecordSheet({ mode: 'manual', editTransaction: tx })}
                              aria-label={`Edit transaksi ${tx.description}`}
                              title="Edit transaksi"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] hover:text-[#146E6E] dark:text-[#C7BCAE] dark:hover:bg-[#352E28]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteTargetId(tx.id)}
                              aria-label={`Hapus transaksi ${tx.description}`}
                              title="Hapus transaksi"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] hover:text-[#B43D36] dark:text-[#C7BCAE] dark:hover:bg-[#352E28]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      {/* Delete Transaction Confirmation Dialog */}
      {(() => {
        const targetTx = deleteTargetId
          ? wsTransactions.find((t) => t.id === deleteTargetId) || null
          : null;
        if (!targetTx) return null;
        const targetAcc = accountMap[targetTx.accountId];
        const targetToAcc = targetTx.toAccountId ? accountMap[targetTx.toAccountId] : null;
        const targetCat = targetTx.categoryId ? categoryMap[targetTx.categoryId] : null;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi hapus transaksi"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-md rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 shadow-2xl dark:border-[#3E362E] dark:bg-[#2A2520]">
              <h3 className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                Hapus Transaksi?
              </h3>
              <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                Transaksi akan ditandai terhapus (soft delete) agar dapat diaudit, dan saldo rekening
                serta statistik dashboard akan diperbarui otomatis.
              </p>

              <div className="mt-4 space-y-1.5 rounded-2xl border border-[#EFE5D5] bg-white p-4 text-xs dark:border-[#3A322A] dark:bg-[#1E1A16]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#5E5247] dark:text-[#C7BCAE]">Deskripsi</span>
                  <span className="font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                    {targetTx.description || targetCat?.name || 'Transaksi'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5E5247] dark:text-[#C7BCAE]">Jenis</span>
                  <span className="font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
                    {targetTx.type === 'income'
                      ? 'Pemasukan'
                      : targetTx.type === 'transfer'
                        ? 'Transfer'
                        : targetTx.type === 'investment'
                          ? 'Investasi'
                          : 'Pengeluaran'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5E5247] dark:text-[#C7BCAE]">Nominal</span>
                  <span className="font-mono font-bold text-[#B43D36] tabular-nums dark:text-[#F48A84]">
                    {formatMoney(targetTx.amount, { currency, hideAmounts: hide })}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5E5247] dark:text-[#C7BCAE]">Rekening</span>
                  <span className="font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
                    {targetTx.type === 'transfer'
                      ? `${targetAcc?.name || '-'} → ${targetToAcc?.name || '-'}`
                      : targetAcc?.name || '-'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5E5247] dark:text-[#C7BCAE]">Tanggal</span>
                  <span className="font-mono font-medium text-[#2A231D] dark:text-[#F5EFE6]">
                    {targetTx.occurredOn}
                  </span>
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTargetId(null)}
                  className="h-10 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      await deleteTransaction(targetTx.id);
                      setDeleteTargetId(null);
                    } finally {
                      setDeleting(false);
                    }
                  }}
                  className="h-10 rounded-xl bg-[#B43D36] px-4 text-xs font-bold text-white hover:bg-[#94312B] disabled:opacity-55"
                >
                  {deleting ? 'Menghapus...' : 'Ya, Hapus Transaksi'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
