'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Tag,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useKaitoFin } from './KaitoFinProvider';
import { AVAILABLE_ICON_NAMES, DynamicIcon } from './icons';
import {
  centsToDecimal,
  evaluateBudgetProgress,
  formatMoney,
  getPeriodDateRange,
  parseMoneyToCents,
  summarizePeriodTransactions,
} from '@/lib/finance';
import { getTodayJakarta } from '@/lib/seed-data';
import type { Category, CategoryKind, Investment, InvestmentKind, RecurringFrequency } from '@/lib/types';

const PASTEL_SWATCHES = ['#FFD9B8', '#CDEEDD', '#C7EAF0', '#FFE9A8', '#F8D3DE'];

export function BudgetsView() {
  const { state, periodPreset, addBudget } = useKaitoFin();
  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;
  const today = getTodayJakarta();

  const [catId, setCatId] = useState('');
  const [amount, setAmount] = useState('');

  const range = useMemo(
    () => getPeriodDateRange(periodPreset, today, state.profile.monthStartDay),
    [periodPreset, today, state.profile.monthStartDay]
  );

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.workspaceId === wsId && c.kind === 'expense' && !c.archivedAt),
    [state.categories, wsId]
  );
  const wsBudgets = useMemo(
    () => state.budgets.filter((b) => b.workspaceId === wsId),
    [state.budgets, wsId]
  );
  const wsTxs = useMemo(
    () => state.transactions.filter((t) => t.workspaceId === wsId && !t.deletedAt),
    [state.transactions, wsId]
  );

  const summary = useMemo(
    () => summarizePeriodTransactions(wsTxs, range.start, range.end),
    [wsTxs, range.start, range.end]
  );

  const progressList = useMemo(
    () => evaluateBudgetProgress(wsBudgets, summary.byExpenseCategory),
    [wsBudgets, summary.byExpenseCategory]
  );

  const catMap = Object.fromEntries(expenseCategories.map((c) => [c.id, c]));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCat = catId || expenseCategories[0]?.id;
    const val = Number(amount);
    if (!targetCat || val <= 0) return;
    await addBudget({
      categoryId: targetCat,
      amount: centsToDecimal(Math.round(val * 100)),
      effectiveFrom: range.start,
      alertAtPct: 80,
    });
    setAmount('');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
          Atur Anggaran Periode ({range.label})
        </h2>
        <p className="mt-0.5 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
          Peringatan otomatis muncul saat pemakaian mencapai 80% dan 100%.
        </p>

        <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            aria-label="Kategori anggaran"
            value={catId || expenseCategories[0]?.id || ''}
            onChange={(e) => setCatId(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          >
            {expenseCategories.length === 0 && <option value="">Buat kategori pengeluaran dulu</option>}
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            required
            min="1000"
            placeholder="Batas anggaran (Rp)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <button
            type="submit"
            disabled={expenseCategories.length === 0}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1F8A8A] text-sm font-semibold text-white hover:bg-[#176E6E] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Simpan Anggaran
          </button>
        </form>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {progressList.map(({ budget, limitCents, spentCents, remainingCents, pct, status }) => {
          const cat = catMap[budget.categoryId];
          const barColor =
            status === 'exceeded' ? '#B43D36' : status === 'warning' ? '#C2820A' : '#237A4B';
          return (
            <div
              key={budget.id}
              className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[#2A231D]"
                    style={{ backgroundColor: cat?.color || '#FFD9B8' }}
                  >
                    <DynamicIcon name={cat?.icon || 'Tag'} className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                      {cat?.name || 'Kategori'}
                    </p>
                    <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                      Terpakai {pct}% dari batas
                    </p>
                  </div>
                </div>
                {status !== 'ok' && (
                  <span
                    className={`flex items-center gap-1 text-xs font-bold ${
                      status === 'exceeded' ? 'text-[#B43D36] dark:text-[#F48A84]' : 'text-[#8C5F00] dark:text-[#FFE9A8]'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {status === 'exceeded' ? 'Melebihi' : 'Hampir Penuh'}
                  </span>
                )}
              </div>

              <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#EFE5D5] dark:bg-[#1E1A16]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${Math.min(100, pct)}%`, backgroundColor: barColor }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="font-medium text-[#4A4036] dark:text-[#D4C9BC]">
                  Aktual: {formatMoney(centsToDecimal(spentCents), { currency, hideAmounts: hide })}
                </span>
                <span className={remainingCents < 0 ? 'font-bold text-[#B43D36] dark:text-[#F48A84]' : 'font-bold text-[#237A4B] dark:text-[#76E0A6]'}>
                  {remainingCents < 0 ? 'Lebih ' : 'Sisa '}
                  {formatMoney(centsToDecimal(Math.abs(remainingCents)), { currency, hideAmounts: hide })}
                </span>
              </div>
              <p className="mt-1 text-right font-mono text-[11px] font-medium text-[#5E5247] tabular-nums dark:text-[#C7BCAE]">
                Batas: {formatMoney(centsToDecimal(limitCents), { currency, hideAmounts: hide })}
              </p>
            </div>
          );
        })}
      </section>
    </div>
  );
}

export function RecurringView() {
  const { state, addRecurring, confirmRecurring } = useKaitoFin();
  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [nextDueOn, setNextDueOn] = useState(getTodayJakarta());

  const wsRules = state.recurringRules.filter((r) => r.workspaceId === wsId);
  const wsAcc = state.accounts.find((a) => a.workspaceId === wsId && a.isActive);
  const wsCat = state.categories.find((c) => c.workspaceId === wsId && c.kind === 'expense');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(amount) <= 0) return;
    await addRecurring({
      title: title.trim(),
      type: 'expense',
      amount: centsToDecimal(Math.round(Number(amount) * 100)),
      categoryId: wsCat?.id || null,
      accountId: wsAcc?.id || null,
      frequency,
      nextDueOn,
    });
    setTitle('');
    setAmount('');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
          Tambah Jadwal Tagihan Rutin
        </h2>
        <p className="mt-0.5 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
          KaitoFin tidak memotong saldo diam-diam — pengingat akan muncul agar Anda konfirmasi saat jatuh tempo.
        </p>
        <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Nama tagihan (mis. Kos bulanan)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <input
            type="number"
            required
            min="100"
            placeholder="Nominal (Rp)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          >
            <option value="monthly">Bulanan</option>
            <option value="weekly">Mingguan</option>
            <option value="daily">Harian</option>
            <option value="yearly">Tahunan</option>
          </select>
          <input
            type="date"
            value={nextDueOn}
            onChange={(e) => setNextDueOn(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <button
            type="submit"
            className="sm:col-span-4 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1F8A8A] text-sm font-semibold text-white hover:bg-[#176E6E]"
          >
            <Plus className="h-4 w-4" />
            Simpan Jadwal Rutin
          </button>
        </form>
      </section>

      <section className="space-y-3">
        {wsRules.map((rule) => (
          <div
            key={rule.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-4 dark:border-[#3A322A] dark:bg-[#2A2520]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFE9A8] text-[#2A231D]">
                <Repeat className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">{rule.title}</p>
                <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                  {rule.frequency} · Berikutnya: {rule.nextDueOn}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-sm font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                {formatMoney(rule.amount, { currency, hideAmounts: hide })}
              </span>
              <button
                type="button"
                onClick={() => confirmRecurring(rule.id, true)}
                className="h-9 rounded-xl border border-[#DFD2BE] px-3 text-xs font-semibold text-[#4A4036] dark:border-[#3E362E] dark:text-[#D4C9BC]"
              >
                Lewati
              </button>
              <button
                type="button"
                onClick={() => confirmRecurring(rule.id, false)}
                className="flex h-9 items-center gap-1 rounded-xl bg-[#1F8A8A] px-3 text-xs font-semibold text-white"
              >
                <Check className="h-3.5 w-3.5" />
                Catat
              </button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

export function InvestmentsView() {
  const { state, addInvestment, updateInvestment, updateInvestmentValue, deleteInvestment } =
    useKaitoFin();
  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;

  const [editingInv, setEditingInv] = useState<Investment | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<InvestmentKind>('mutual_fund');
  const [costBasis, setCostBasis] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [quickValueId, setQuickValueId] = useState<string | null>(null);
  const [quickVal, setQuickVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const wsInvestments = state.investments.filter((i) => i.workspaceId === wsId);

  const startEdit = (inv: Investment) => {
    setEditingInv(inv);
    setName(inv.name);
    setKind(inv.kind);
    setCostBasis(String(Math.round(parseMoneyToCents(inv.costBasis) / 100)));
    setCurrentValue(String(Math.round(parseMoneyToCents(inv.currentValue) / 100)));
  };

  const resetForm = () => {
    setEditingInv(null);
    setName('');
    setKind('mutual_fund');
    setCostBasis('');
    setCurrentValue('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || Number(costBasis) <= 0) return;
    const cost = Number(costBasis);
    const val = Number(currentValue || cost);
    const payload = {
      kind,
      name: name.trim(),
      symbol: editingInv?.symbol ?? null,
      units: editingInv?.units ?? '1',
      costBasis: centsToDecimal(Math.round(cost * 100)),
      currentValue: centsToDecimal(Math.round(val * 100)),
      updatedOn: getTodayJakarta(),
    };
    if (editingInv) {
      await updateInvestment(editingInv.id, payload);
    } else {
      await addInvestment(payload);
    }
    resetForm();
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              {editingInv ? `Edit Investasi: ${editingInv.name}` : 'Catat Portofolio Investasi Manual'}
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Tambah, edit, atau hapus instrumen; untung/rugi dan Total Aset otomatis terhitung.
            </p>
          </div>
          {editingInv && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-[#DFD2BE] px-3 py-1.5 text-xs font-semibold text-[#4A4036] dark:border-[#3E362E] dark:text-[#D4C9BC]"
            >
              Batal Edit
            </button>
          )}
        </div>
        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Nama instrumen (mis. RDPU)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as InvestmentKind)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          >
            <option value="mutual_fund">Reksa Dana</option>
            <option value="stock">Saham</option>
            <option value="gold">Emas</option>
            <option value="deposit">Deposito</option>
            <option value="crypto">Kripto (Catatan)</option>
          </select>
          <input
            type="number"
            required
            min="100"
            placeholder="Modal beli (Rp)"
            value={costBasis}
            onChange={(e) => setCostBasis(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <input
            type="number"
            min="0"
            placeholder="Nilai saat ini (Rp)"
            value={currentValue}
            onChange={(e) => setCurrentValue(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <button
            type="submit"
            className="sm:col-span-4 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1F8A8A] text-sm font-semibold text-white hover:bg-[#176E6E]"
          >
            <Plus className="h-4 w-4" />
            {editingInv ? 'Simpan Perubahan Investasi' : 'Tambah Investasi'}
          </button>
        </form>
      </section>

      {wsInvestments.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#D8C9B2] bg-[#FFFAF0] py-10 text-center dark:border-[#3A322A] dark:bg-[#2A2520]">
          <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            Belum ada portofolio investasi
          </p>
          <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Tambahkan reksa dana, saham, emas, atau deposito di formulir atas.
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {wsInvestments.map((inv) => {
            const costC = parseMoneyToCents(inv.costBasis);
            const valC = parseMoneyToCents(inv.currentValue);
            const profitC = valC - costC;
            const pct = costC > 0 ? ((profitC / costC) * 100).toFixed(1) : '0.0';
            return (
              <div
                key={inv.id}
                className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#CDEEDD] text-[#2A231D]">
                      <TrendingUp className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                        {inv.name}
                      </p>
                      <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                        Diperbarui {inv.updatedOn}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        profitC >= 0 ? 'text-[#237A4B] dark:text-[#76E0A6]' : 'text-[#B43D36] dark:text-[#F48A84]'
                      }`}
                    >
                      {profitC >= 0 ? '+' : ''}
                      {pct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => startEdit(inv)}
                      aria-label={`Edit investasi ${inv.name}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] hover:text-[#146E6E] dark:text-[#C7BCAE]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {confirmDeleteId === inv.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteInvestment(inv.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-lg bg-[#B43D36] px-2 py-1 text-[10px] font-bold text-white"
                      >
                        Hapus?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(inv.id)}
                        aria-label={`Hapus investasi ${inv.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] hover:text-[#B43D36] dark:text-[#C7BCAE]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="font-medium text-[#5E5247] dark:text-[#C7BCAE]">Nilai Terkini</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                      {formatMoney(inv.currentValue, { currency, hideAmounts: hide })}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-[#5E5247] dark:text-[#C7BCAE]">Modal / Untung</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[#4A4036] tabular-nums dark:text-[#D4C9BC]">
                      {formatMoney(inv.costBasis, { currency, hideAmounts: hide })}
                    </p>
                    <p
                      className={`font-mono text-xs font-bold tabular-nums ${
                        profitC >= 0 ? 'text-[#237A4B] dark:text-[#76E0A6]' : 'text-[#B43D36] dark:text-[#F48A84]'
                      }`}
                    >
                      {formatMoney(centsToDecimal(profitC), {
                        currency,
                        hideAmounts: hide,
                        showSign: true,
                      })}
                    </p>
                  </div>
                </div>

                {quickValueId === inv.id ? (
                  <div className="mt-4 flex gap-2">
                    <input
                      type="number"
                      placeholder="Nilai baru (Rp)"
                      value={quickVal}
                      onChange={(e) => setQuickVal(e.target.value)}
                      className="h-9 flex-1 rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const n = Number(quickVal);
                        if (n >= 0) {
                          await updateInvestmentValue(inv.id, centsToDecimal(Math.round(n * 100)));
                          setQuickValueId(null);
                        }
                      }}
                      className="h-9 rounded-xl bg-[#1F8A8A] px-3 text-xs font-bold text-white"
                    >
                      Simpan
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickValueId(inv.id);
                      setQuickVal(String(Math.round(valC / 100)));
                    }}
                    className="mt-4 h-9 w-full rounded-xl border border-[#DFD2BE] text-xs font-semibold text-[#3A322B] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:text-[#D4C9BC]"
                  >
                    Perbarui Nilai Terkini
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

export function GoalsView() {
  const { state, addGoal, addGoalProgress } = useKaitoFin();
  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;

  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('0');
  const [dueOn, setDueOn] = useState('');

  const wsGoals = state.goals.filter((g) => g.workspaceId === wsId);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || Number(target) <= 0) return;
    await addGoal({
      name: name.trim(),
      targetAmount: centsToDecimal(Math.round(Number(target) * 100)),
      savedAmount: centsToDecimal(Math.round(Math.max(0, Number(saved)) * 100)),
      dueOn: dueOn || null,
    });
    setName('');
    setTarget('');
    setSaved('0');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
          Buat Target Tabungan Baru
        </h2>
        <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Nama target (mis. Laptop baru)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <input
            type="number"
            required
            min="1000"
            placeholder="Target nominal (Rp)"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <input
            type="number"
            min="0"
            placeholder="Terkumpul saat ini"
            value={saved}
            onChange={(e) => setSaved(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <input
            type="date"
            value={dueOn}
            onChange={(e) => setDueOn(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <button
            type="submit"
            className="sm:col-span-4 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1F8A8A] text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Simpan Target
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {wsGoals.map((goal) => {
          const tCents = parseMoneyToCents(goal.targetAmount);
          const sCents = parseMoneyToCents(goal.savedAmount);
          const pct = tCents > 0 ? Math.min(100, Math.round((sCents / tCents) * 100)) : 0;
          return (
            <div
              key={goal.id}
              className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F8D3DE] text-[#2A231D]">
                    <Target className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">{goal.name}</p>
                    <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                      {goal.dueOn ? `Tenggat ${goal.dueOn}` : 'Tanpa tenggat'} · {pct}%
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => addGoalProgress(goal.id, '100000.00')}
                  className="h-9 rounded-xl bg-[#1F8A8A]/14 px-3 text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]"
                >
                  +Rp100rb
                </button>
              </div>
              <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#EFE5D5] dark:bg-[#1E1A16]">
                <div className="h-full rounded-full bg-[#1F8A8A]" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-2 flex justify-between font-mono text-xs tabular-nums">
                <span className="font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                  {formatMoney(goal.savedAmount, { currency, hideAmounts: hide })}
                </span>
                <span className="font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                  Target {formatMoney(goal.targetAmount, { currency, hideAmounts: hide })}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReimburseView() {
  const { state, settleReimbursement } = useKaitoFin();
  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;

  const wsAccounts = state.accounts.filter((a) => a.workspaceId === wsId && a.isActive);
  const items = state.transactions.filter(
    (t) => t.workspaceId === wsId && !t.deletedAt && t.reimbursementStatus
  );

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
          Daftar Talangan & Reimburse
        </h2>
        <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
          Saat uang pengganti diterima, pengeluaran terkait dikeluarkan dari laporan pengeluaran bersih.
        </p>

        {items.length === 0 ? (
          <p className="py-8 text-center text-sm font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Belum ada transaksi bertanda Reimburse. Aktifkan centang Reimburse saat mencatat pengeluaran.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {items.map((tx) => (
              <div
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EFE5D5] bg-white p-4 dark:border-[#3A322A] dark:bg-[#221E1A]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#C7EAF0] text-[#2A231D]">
                    <RotateCcw className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">{tx.description}</p>
                    <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                      {tx.occurredOn} ·{' '}
                      {tx.reimbursementStatus === 'settled' ? 'Sudah Diganti' : 'Menunggu Penggantian'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                    {formatMoney(tx.amount, { currency, hideAmounts: hide })}
                  </span>
                  {tx.reimbursementStatus === 'pending' && wsAccounts[0] && (
                    <button
                      type="button"
                      onClick={() => settleReimbursement(tx.id, wsAccounts[0].id)}
                      className="h-9 rounded-xl bg-[#237A4B] px-3.5 text-xs font-semibold text-white hover:bg-[#1B603B]"
                    >
                      Uang Sudah Kembali
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function BookmarksView() {
  const { state, openRecordSheet, addTemplate } = useKaitoFin();
  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');

  const wsTemplates = state.templates.filter((t) => t.workspaceId === wsId);
  const wsAcc = state.accounts.find((a) => a.workspaceId === wsId && a.isActive);
  const wsCat = state.categories.find((c) => c.workspaceId === wsId && c.kind === 'expense');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || Number(amount) <= 0) return;
    await addTemplate({
      name: name.trim(),
      type: 'expense',
      amount: centsToDecimal(Math.round(Number(amount) * 100)),
      categoryId: wsCat?.id || null,
      accountId: wsAcc?.id || null,
      description: name.trim(),
    });
    setName('');
    setAmount('');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
          Templat Transaksi Favorit (Sekali Tap)
        </h2>
        <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Nama bookmark (mis. Parkir Kampus)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <input
            type="number"
            required
            min="100"
            placeholder="Nominal (Rp)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          />
          <button
            type="submit"
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#1F8A8A] text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Simpan Bookmark
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {wsTemplates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() =>
              openRecordSheet({
                mode: 'manual',
                type: tpl.type,
                amount: tpl.amount,
                categoryId: tpl.categoryId,
                accountId: tpl.accountId,
                description: tpl.description,
              })
            }
            className="flex items-center justify-between rounded-2xl border border-[#EDE1CE] bg-[#FFFAF0] p-4 text-left transition-colors hover:border-[#1F8A8A] dark:border-[#3A322A] dark:bg-[#2A2520]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFE9A8] text-[#2A231D]">
                <Bookmark className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">{tpl.name}</p>
                <p className="font-mono text-xs font-medium text-[#5E5247] tabular-nums dark:text-[#C7BCAE]">
                  {formatMoney(tpl.amount, { currency, hideAmounts: hide })}
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]">Pakai →</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function CategoriesView() {
  const {
    state,
    activeWorkspaceType,
    addCategory,
    updateCategory,
    archiveCategory,
    unarchiveCategory,
    deleteCategory,
  } = useKaitoFin();
  const wsId = state.activeWorkspaceId;
  const [kindTab, setKindTab] = useState<CategoryKind>('expense');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('Tag');
  const [color, setColor] = useState(PASTEL_SWATCHES[0]);
  const [deleteTargetCat, setDeleteTargetCat] = useState<Category | null>(null);

  const allWsCategories = state.categories.filter((c) => c.workspaceId === wsId);
  const activeList = allWsCategories.filter((c) => c.kind === kindTab && !c.archivedAt);
  const archivedList = allWsCategories.filter((c) => c.kind === kindTab && Boolean(c.archivedAt));

  const startEdit = (cat: Category) => {
    setEditingCat(cat);
    setKindTab(cat.kind);
    setName(cat.name);
    setDescription(cat.description || '');
    setIcon(cat.icon);
    setColor(cat.color);
  };

  const resetForm = () => {
    setEditingCat(null);
    setName('');
    setDescription('');
    setIcon('Tag');
    setColor(PASTEL_SWATCHES[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingCat) {
      await updateCategory(editingCat.id, {
        name: name.trim(),
        kind: kindTab,
        icon,
        color,
        description: description.trim() || null,
      });
    } else {
      await addCategory({
        kind: kindTab,
        name: name.trim(),
        icon,
        color,
        description: description.trim() || null,
      });
    }
    resetForm();
  };

  const usedCount = (catId: string) =>
    state.transactions.filter((t) => t.workspaceId === wsId && t.categoryId === catId).length;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Kelola Kategori ({activeWorkspaceType === 'business' ? 'Usaha' : 'Personal'})
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Kategori terisolasi per akun. Kategori yang sudah dipakai transaksi hanya dapat diarsipkan agar riwayat tetap tampil.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {editingCat && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-[#DFD2BE] px-3 py-1.5 text-xs font-semibold text-[#4A4036] dark:border-[#3E362E] dark:text-[#D4C9BC]"
              >
                Batal Edit
              </button>
            )}
            <div className="flex rounded-xl bg-[#F3E9D8] p-1 dark:bg-[#1E1A16]">
              {(
                [
                  { id: 'expense', label: 'Pengeluaran', activeClass: 'text-[#B43D36] dark:text-[#F48A84]' },
                  { id: 'income', label: 'Pemasukan', activeClass: 'text-[#237A4B] dark:text-[#76E0A6]' },
                  { id: 'investment', label: 'Investasi', activeClass: 'text-[#146E6E] dark:text-[#5CD6D6]' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setKindTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    kindTab === tab.id
                      ? `bg-[#FFFAF0] shadow-xs dark:bg-[#2A2520] ${tab.activeClass}`
                      : 'text-[#5E5247] dark:text-[#C7BCAE]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            required
            aria-label="Nama kategori"
            placeholder="Nama kategori baru"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] placeholder:text-[#66594C] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6] dark:placeholder:text-[#ABA093]"
          />
          <input
            type="text"
            aria-label="Deskripsi kategori opsional"
            placeholder="Deskripsi opsional"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] placeholder:text-[#66594C] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6] dark:placeholder:text-[#ABA093]"
          />
          <select
            aria-label="Pilih ikon kategori"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            className="h-11 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          >
            {AVAILABLE_ICON_NAMES.map((ic) => (
              <option key={ic} value={ic}>
                Ikon: {ic}
              </option>
            ))}
          </select>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {PASTEL_SWATCHES.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  aria-label={`Pilih warna ${sw}`}
                  onClick={() => setColor(sw)}
                  className={`h-7 w-7 rounded-full border-2 ${
                    color === sw ? 'border-[#177373] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: sw }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C]"
            >
              <Tag className="h-4 w-4" />
              {editingCat ? 'Simpan' : 'Tambah'}
            </button>
          </div>
        </form>
      </section>

      {activeList.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#D8C9B2] bg-[#FFFAF0] p-6 text-center dark:border-[#3A322A] dark:bg-[#2A2520]">
          <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            Belum ada kategori{' '}
            {kindTab === 'income' ? 'pemasukan' : kindTab === 'investment' ? 'investasi' : 'pengeluaran'}
          </p>
          <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Tambahkan kategori kustom Anda sendiri melalui formulir di atas.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {activeList.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-[#EDE1CE] bg-[#FFFAF0] p-3.5 dark:border-[#3A322A] dark:bg-[#2A2520]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#2A231D]"
                  style={{ backgroundColor: cat.color }}
                >
                  <DynamicIcon name={cat.icon} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                    {cat.name}
                  </p>
                  {cat.description && (
                    <p className="truncate text-[11px] text-[#5E5247] dark:text-[#C7BCAE]">
                      {cat.description}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(cat)}
                  aria-label={`Edit kategori ${cat.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] hover:text-[#146E6E] dark:text-[#C7BCAE]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTargetCat(cat)}
                  aria-label={`Hapus atau arsipkan kategori ${cat.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] hover:text-[#B43D36] dark:text-[#C7BCAE]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {archivedList.length > 0 && (
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5E5247] dark:text-[#C7BCAE]">
            Kategori Diarsipkan ({archivedList.length})
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {archivedList.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-[#EDE1CE] bg-white/70 p-3 opacity-80 dark:border-[#3A322A] dark:bg-[#1E1A16]"
              >
                <span className="truncate text-xs font-bold text-[#4A4036] dark:text-[#D4C9BC]">
                  {cat.name}
                </span>
                <button
                  type="button"
                  onClick={() => unarchiveCategory(cat.id)}
                  className="rounded-lg border border-[#177373]/40 px-2.5 py-1 text-[11px] font-bold text-[#146E6E] dark:text-[#5CD6D6]"
                >
                  Pulihkan
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {deleteTargetCat && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hapus atau arsipkan kategori"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 shadow-2xl dark:border-[#3E362E] dark:bg-[#2A2520]">
            <h3 className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
              Hapus Kategori: {deleteTargetCat.name}?
            </h3>
            {usedCount(deleteTargetCat.id) > 0 ? (
              <div className="mt-3 rounded-2xl border border-[#177373]/30 bg-[#E6F4F6] p-3.5 text-xs font-medium text-[#143D3F] dark:bg-[#192C30] dark:text-[#B9E2E2]">
                Kategori ini dipakai pada <strong>{usedCount(deleteTargetCat.id)} transaksi</strong>.
                Untuk menjaga histori transaksi lama tetap tampil dengan benar, silakan{' '}
                <strong>Arsipkan</strong> kategori ini.
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#4A4036] dark:text-[#D4C9BC]">
                Kategori ini belum digunakan pada transaksi mana pun sehingga dapat dihapus langsung.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetCat(null)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
              >
                Batal
              </button>
              {usedCount(deleteTargetCat.id) > 0 ? (
                <button
                  type="button"
                  onClick={async () => {
                    await archiveCategory(deleteTargetCat.id);
                    setDeleteTargetCat(null);
                  }}
                  className="h-10 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C]"
                >
                  Arsipkan Kategori
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteCategory(deleteTargetCat.id);
                    setDeleteTargetCat(null);
                  }}
                  className="h-10 rounded-xl bg-[#B43D36] px-4 text-xs font-bold text-white hover:bg-[#94312B]"
                >
                  Ya, Hapus
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
