'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CreditCard,
  Gem,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useKaitoFin } from './KaitoFinProvider';
import { AVAILABLE_ICON_NAMES, DynamicIcon } from './icons';
import {
  calculateNetWorth,
  centsToDecimal,
  computeAccountSummaryAndTimeline,
  formatMoney,
  parseMoneyToCents,
} from '@/lib/finance';
import { getTodayJakarta } from '@/lib/seed-data';
import type { Account, AccountKind, Liability, LiabilityKind, OtherAsset } from '@/lib/types';

const ACCOUNT_COLORS = ['#FFD9B8', '#C7EAF0', '#CDEEDD', '#FFE9A8', '#F8D3DE'];

export function AssetsView() {
  const {
    state,
    openRecordSheet,
    addAccount,
    updateAccount,
    archiveAccount,
    deleteAccount,
    addOtherAsset,
    updateOtherAsset,
    deleteOtherAsset,
    addLiability,
    updateLiability,
    deleteLiability,
    setActiveView,
  } = useKaitoFin();

  const wsId = state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;

  // Account form state (add & edit)
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [accName, setAccName] = useState('');
  const [accKind, setAccKind] = useState<AccountKind>('bank');
  const [accBalance, setAccBalance] = useState('0');
  const [accIcon, setAccIcon] = useState('Landmark');
  const [accColor, setAccColor] = useState(ACCOUNT_COLORS[0]);
  const [accDesc, setAccDesc] = useState('');
  const [accAllowNeg, setAccAllowNeg] = useState(false);
  const [deleteModalAccId, setDeleteModalAccId] = useState<string | null>(null);
  const [detailAccountId, setDetailAccountId] = useState<string | null>(null);

  // Other Asset form state (add & edit)
  const [showOtherAssetForm, setShowOtherAssetForm] = useState(false);
  const [editingOtherAsset, setEditingOtherAsset] = useState<OtherAsset | null>(null);
  const [oaName, setOaName] = useState('');
  const [oaValue, setOaValue] = useState('');
  const [oaAsOf, setOaAsOf] = useState(() => getTodayJakarta());
  const [confirmDeleteOaId, setConfirmDeleteOaId] = useState<string | null>(null);

  // Liability form state (add & edit)
  const [showLiabilityForm, setShowLiabilityForm] = useState(false);
  const [editingLiability, setEditingLiability] = useState<Liability | null>(null);
  const [liabName, setLiabName] = useState('');
  const [liabCounterparty, setLiabCounterparty] = useState('');
  const [liabPrincipal, setLiabPrincipal] = useState('');
  const [liabDueOn, setLiabDueOn] = useState('');
  const [liabKind, setLiabKind] = useState<LiabilityKind>('personal_debt');
  const [confirmDeleteLiabId, setConfirmDeleteLiabId] = useState<string | null>(null);

  const wsAccounts = useMemo(
    () => state.accounts.filter((a) => a.workspaceId === wsId && a.isActive),
    [state.accounts, wsId]
  );
  const wsTxs = useMemo(
    () => state.transactions.filter((t) => t.workspaceId === wsId && !t.deletedAt),
    [state.transactions, wsId]
  );
  const wsInvestments = useMemo(
    () => state.investments.filter((i) => i.workspaceId === wsId),
    [state.investments, wsId]
  );
  const wsOtherAssets = useMemo(
    () => state.otherAssets.filter((o) => o.workspaceId === wsId),
    [state.otherAssets, wsId]
  );
  const wsLiabilities = useMemo(
    () => state.liabilities.filter((l) => l.workspaceId === wsId && !l.closedAt),
    [state.liabilities, wsId]
  );

  const nw = useMemo(
    () =>
      calculateNetWorth({
        accounts: wsAccounts,
        transactions: wsTxs,
        investments: wsInvestments,
        otherAssets: wsOtherAssets,
        liabilities: wsLiabilities,
      }),
    [wsAccounts, wsTxs, wsInvestments, wsOtherAssets, wsLiabilities]
  );

  const assetDistribution = useMemo(() => {
    return [
      { name: 'Rekening & Kas', value: Math.max(0, nw.liquidAccountsCents) / 100, color: '#8ED2DF' },
      { name: 'Investasi', value: Math.max(0, nw.investmentsCents) / 100, color: '#8AD4AF' },
      { name: 'Aset Lainnya', value: Math.max(0, nw.otherAssetsCents) / 100, color: '#F0CF73' },
    ].filter((i) => i.value > 0);
  }, [nw]);

  const startEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccKind(acc.kind);
    setAccBalance(String(Math.round(parseMoneyToCents(acc.openingBalance) / 100)));
    setAccIcon(acc.icon || 'Wallet');
    setAccColor(acc.color || ACCOUNT_COLORS[0]);
    setAccDesc(acc.description || '');
    setAccAllowNeg(acc.allowNegative);
    setShowAccountForm(true);
  };

  const resetAccountForm = () => {
    setEditingAccount(null);
    setAccName('');
    setAccKind('bank');
    setAccBalance('0');
    setAccIcon('Landmark');
    setAccColor(ACCOUNT_COLORS[wsAccounts.length % ACCOUNT_COLORS.length]);
    setAccDesc('');
    setAccAllowNeg(false);
    setShowAccountForm(false);
  };

  const handleSubmitAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    const bal = Math.max(0, Number(accBalance || 0));
    if (editingAccount) {
      await updateAccount(editingAccount.id, {
        name: accName.trim(),
        kind: accKind,
        openingBalance: centsToDecimal(Math.round(bal * 100)),
        allowNegative: accAllowNeg,
        icon: accIcon,
        color: accColor,
        description: accDesc.trim() || null,
      });
    } else {
      await addAccount({
        name: accName.trim(),
        kind: accKind,
        openingBalance: centsToDecimal(Math.round(bal * 100)),
        allowNegative: accAllowNeg,
        icon: accIcon,
        color: accColor,
        description: accDesc.trim() || null,
      });
    }
    resetAccountForm();
  };

  const startEditOtherAsset = (oa: OtherAsset) => {
    setEditingOtherAsset(oa);
    setOaName(oa.name);
    setOaValue(String(Math.round(parseMoneyToCents(oa.currentValue) / 100)));
    setOaAsOf(oa.asOf || getTodayJakarta());
    setShowOtherAssetForm(true);
  };

  const resetOtherAssetForm = () => {
    setEditingOtherAsset(null);
    setOaName('');
    setOaValue('');
    setOaAsOf(getTodayJakarta());
    setShowOtherAssetForm(false);
  };

  const handleSubmitOtherAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(oaValue);
    if (!oaName.trim() || !Number.isFinite(num) || num < 0) return;
    const payload = {
      name: oaName.trim(),
      currentValue: centsToDecimal(Math.round(num * 100)),
      asOf: oaAsOf || getTodayJakarta(),
    };
    if (editingOtherAsset) {
      await updateOtherAsset(editingOtherAsset.id, payload);
    } else {
      await addOtherAsset(payload);
    }
    resetOtherAssetForm();
  };

  const startEditLiability = (liab: Liability) => {
    setEditingLiability(liab);
    setLiabName(liab.name);
    setLiabCounterparty(liab.counterparty);
    setLiabPrincipal(String(Math.round(parseMoneyToCents(liab.principal) / 100)));
    setLiabDueOn(liab.dueOn || '');
    setLiabKind(liab.kind);
    setShowLiabilityForm(true);
  };

  const resetLiabilityForm = () => {
    setEditingLiability(null);
    setLiabName('');
    setLiabCounterparty('');
    setLiabPrincipal('');
    setLiabDueOn('');
    setLiabKind('personal_debt');
    setShowLiabilityForm(false);
  };

  const handleSubmitLiability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liabName.trim() || Number(liabPrincipal) <= 0) return;
    const payload = {
      name: liabName.trim(),
      kind: liabKind,
      counterparty: liabCounterparty.trim() || 'Pribadi',
      principal: centsToDecimal(Math.round(Number(liabPrincipal) * 100)),
      dueOn: liabDueOn || null,
      installmentAmount: editingLiability?.installmentAmount ?? null,
    };
    if (editingLiability) {
      await updateLiability(editingLiability.id, payload);
    } else {
      await addLiability(payload);
    }
    resetLiabilityForm();
  };

  const debtPayCategory = state.categories.find(
    (c) => c.workspaceId === wsId && c.kind === 'expense' && c.name.toLowerCase().includes('utang')
  );

  return (
    <div className="space-y-6">
      {/* Top Net Worth Summary */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-3xl border border-[#1F8A8A]/25 bg-[#1F8A8A] p-5 text-white shadow-sm">
          <p className="text-xs font-semibold text-white/90">Kekayaan Bersih (Net Worth)</p>
          <p data-testid="kpi-networth" className="mt-2 font-mono text-2xl font-bold tabular-nums sm:text-[26px]">
            {formatMoney(centsToDecimal(nw.netWorthCents), { currency, hideAmounts: hide })}
          </p>
          <p className="mt-1 text-[11px] text-white/85">Total Aset dikurangi Kewajiban</p>
        </div>

        <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <p className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">Total Aset</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#237A4B] tabular-nums dark:text-[#76E0A6]">
            {formatMoney(centsToDecimal(nw.totalAssetsCents), { currency, hideAmounts: hide })}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            {wsAccounts.length} rekening · {wsInvestments.length} investasi · {wsOtherAssets.length} aset lainnya
          </p>
        </div>

        <div className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <p className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">Total Kewajiban</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#B43D36] tabular-nums dark:text-[#F48A84]">
            {formatMoney(centsToDecimal(nw.totalLiabilitiesCents), { currency, hideAmounts: hide })}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            {wsLiabilities.length} kewajiban & cicilan aktif
          </p>
        </div>
      </section>

      {/* Accounts Section */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Daftar Rekening & Dompet ({wsAccounts.length})
            </h2>
            <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Tambah, edit, atau hapus rekening. Saldo dihitung otomatis dari ledger transaksi.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {wsAccounts.length >= 2 && (
              <button
                type="button"
                onClick={() => openRecordSheet({ mode: 'manual', type: 'transfer' })}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-[#466799]/35 bg-[#466799]/10 px-3.5 text-xs font-semibold text-[#2E4D7B] hover:bg-[#466799]/20 dark:text-[#9FC0F2]"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Transfer
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (showAccountForm) {
                  resetAccountForm();
                } else {
                  setEditingAccount(null);
                  setShowAccountForm(true);
                }
              }}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1F8A8A] px-3.5 text-xs font-semibold text-white hover:bg-[#176E6E]"
            >
              <Plus className="h-3.5 w-3.5" />
              {showAccountForm ? 'Tutup' : 'Rekening'}
            </button>
          </div>
        </div>

        {showAccountForm && (
          <form
            onSubmit={handleSubmitAccount}
            className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[#DFD2BE] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-[#3E362E] dark:bg-[#1E1A16]"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                Nama Aset / Rekening
              </label>
              <input
                type="text"
                required
                placeholder="Mis. SeaBank, BCA, GoPay, Cash"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] placeholder:text-[#66594C] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6] dark:placeholder:text-[#ABA093]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                Jenis Aset
              </label>
              <select
                value={accKind}
                onChange={(e) => setAccKind(e.target.value as AccountKind)}
                className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              >
                <option value="bank">Bank</option>
                <option value="ewallet">E-Wallet</option>
                <option value="cash">Cash / Tunai</option>
                <option value="savings">Tabungan</option>
                <option value="investment">Investasi</option>
                <option value="other">Rekening Lainnya</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                Saldo Awal (Rp)
              </label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={accBalance}
                onChange={(e) => setAccBalance(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                Ikon
              </label>
              <select
                value={accIcon}
                onChange={(e) => setAccIcon(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              >
                {AVAILABLE_ICON_NAMES.map((ic) => (
                  <option key={ic} value={ic}>
                    {ic}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                Deskripsi Opsional
              </label>
              <input
                type="text"
                placeholder="Mis. Rekening gaji utama atau dompet harian"
                value={accDesc}
                onChange={(e) => setAccDesc(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] placeholder:text-[#66594C] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6] dark:placeholder:text-[#ABA093]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                Warna Kartu
              </label>
              <div className="flex h-10 items-center gap-2">
                {ACCOUNT_COLORS.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    aria-label={`Pilih warna ${sw}`}
                    onClick={() => setAccColor(sw)}
                    className={`h-7 w-7 rounded-full border-2 ${
                      accColor === sw ? 'border-[#177373] scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: sw }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="h-10 w-full rounded-xl bg-[#177373] text-xs font-bold text-white hover:bg-[#125C5C]"
              >
                {editingAccount ? 'Simpan Perubahan' : 'Simpan Rekening'}
              </button>
            </div>
            <label className="sm:col-span-2 lg:col-span-4 flex items-center gap-2 text-xs font-medium text-[#4A4036] dark:text-[#D4C9BC]">
              <input
                type="checkbox"
                checked={accAllowNeg}
                onChange={(e) => setAccAllowNeg(e.target.checked)}
                className="accent-[#177373]"
              />
              Izinkan saldo negatif pada rekening ini
            </label>
          </form>
        )}

        {wsAccounts.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-[#D8C9B2] p-6 text-center dark:border-[#463D34]">
            <p className="text-sm font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
              Belum ada rekening atau dompet
            </p>
            <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Klik tombol &ldquo;+ Rekening&rdquo; di kanan atas untuk menambahkan rekening bank, e-wallet, atau tunai.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {wsAccounts.map((acc) => {
              const bal = nw.accountBalances[acc.id] ?? 0;
              return (
                <div
                  key={acc.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5D7C3] p-4 dark:border-[#3A322A]"
                  style={{ backgroundColor: state.profile.darkMode ? '#221E1A' : `${acc.color}66` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-[#2A231D]"
                      style={{ backgroundColor: acc.color }}
                    >
                      <DynamicIcon name={acc.icon} className="h-4 w-4" />
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditAccount(acc)}
                        aria-label={`Edit rekening ${acc.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/80 text-[#4A4036] hover:text-[#146E6E] dark:bg-[#2A2520] dark:text-[#D4C9BC]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteModalAccId(acc.id)}
                        aria-label={`Hapus rekening ${acc.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/80 text-[#4A4036] hover:text-[#B43D36] dark:bg-[#2A2520] dark:text-[#D4C9BC]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailAccountId(acc.id)}
                    className="mt-4 w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#177373] rounded-lg"
                  >
                    <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                      {acc.kind === 'ewallet'
                        ? 'E-Wallet'
                        : acc.kind === 'cash'
                          ? 'Cash / Tunai'
                          : acc.kind === 'savings'
                            ? 'Tabungan'
                            : acc.kind === 'investment'
                              ? 'Investasi'
                              : acc.kind === 'other'
                                ? 'Lainnya'
                                : 'Bank'}
                    </p>
                    <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">{acc.name}</p>
                    {acc.description && (
                      <p className="truncate text-[11px] text-[#5E5247] dark:text-[#C7BCAE]">
                        {acc.description}
                      </p>
                    )}
                    <p className="mt-0.5 font-mono text-lg font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                      {formatMoney(centsToDecimal(bal), { currency, hideAmounts: hide })}
                    </p>
                    <p className="mt-1 text-[11px] font-bold text-[#146E6E] dark:text-[#5CD6D6]">
                      Lihat Detail →
                    </p>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Other Assets Section (Properti, Emas Fisik, Kendaraan, dll.) */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Aset Lainnya ({wsOtherAssets.length})
            </h2>
            <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Catat aset non-rekening seperti emas fisik, kendaraan, gadget, properti, atau piutang.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (showOtherAssetForm) {
                resetOtherAssetForm();
              } else {
                setEditingOtherAsset(null);
                setShowOtherAssetForm(true);
              }
            }}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-[#DFD2BE] bg-white px-3.5 text-xs font-bold text-[#2A231D] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          >
            <Plus className="h-3.5 w-3.5" />
            {showOtherAssetForm ? 'Tutup' : 'Tambah Aset'}
          </button>
        </div>

        {showOtherAssetForm && (
          <form
            onSubmit={handleSubmitOtherAsset}
            className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[#DFD2BE] bg-white p-4 sm:grid-cols-4 dark:border-[#3E362E] dark:bg-[#1E1A16]"
          >
            <input
              type="text"
              required
              placeholder="Nama aset (mis. Emas Antam 5g)"
              value={oaName}
              onChange={(e) => setOaName(e.target.value)}
              className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
            />
            <input
              type="number"
              required
              min="0"
              placeholder="Nilai saat ini (Rp)"
              value={oaValue}
              onChange={(e) => setOaValue(e.target.value)}
              className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
            />
            <input
              type="date"
              value={oaAsOf}
              onChange={(e) => setOaAsOf(e.target.value)}
              className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#1F8A8A] text-xs font-bold text-white hover:bg-[#176E6E]"
            >
              {editingOtherAsset ? 'Simpan Perubahan' : 'Simpan Aset'}
            </button>
          </form>
        )}

        {wsOtherAssets.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-[#FBF3E4]/70 py-5 text-center text-xs font-medium text-[#5E5247] dark:bg-[#1E1A16] dark:text-[#C7BCAE]">
            Belum ada aset lainnya yang dicatat.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {wsOtherAssets.map((oa) => (
              <div
                key={oa.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#EFE5D5] bg-white p-4 dark:border-[#3A322A] dark:bg-[#221E1A]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE9A8] text-[#2A231D]">
                    <Gem className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                      {oa.name}
                    </p>
                    <p className="font-mono text-sm font-bold text-[#237A4B] tabular-nums dark:text-[#76E0A6]">
                      {formatMoney(oa.currentValue, { currency, hideAmounts: hide })}
                    </p>
                    <p className="text-[11px] font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                      Per {oa.asOf}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditOtherAsset(oa)}
                    aria-label={`Edit aset ${oa.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] hover:text-[#146E6E] dark:text-[#C7BCAE]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {confirmDeleteOaId === oa.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteOtherAsset(oa.id);
                        setConfirmDeleteOaId(null);
                      }}
                      className="rounded-lg bg-[#B43D36] px-2 py-1 text-[10px] font-bold text-white"
                    >
                      Hapus?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOaId(oa.id)}
                      aria-label={`Hapus aset ${oa.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] hover:text-[#B43D36] dark:text-[#C7BCAE]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Asset Distribution + Liabilities Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Asset Distribution */}
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 lg:col-span-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Distribusi Aset
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('investments')}
              className="flex items-center gap-1 text-xs font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Kelola Investasi
            </button>
          </div>

          {assetDistribution.length === 0 ? (
            <p className="py-10 text-center text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Tambahkan rekening, investasi, atau aset lainnya untuk melihat distribusi aset.
            </p>
          ) : (
            <>
              <div className="mt-3 h-44 w-full min-w-0">
                <ResponsiveContainer width="100%" height={176}>
                  <PieChart>
                    <Pie
                      data={assetDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={3}
                      isAnimationActive={false}
                    >
                      {assetDistribution.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} stroke="none" />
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

              <div className="mt-2 space-y-2">
                {assetDistribution.map((item) => {
                  const pct =
                    nw.totalAssetsCents > 0
                      ? Math.round(((item.value * 100) / nw.totalAssetsCents) * 100)
                      : 0;
                  return (
                    <div key={item.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-sm"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
                          {item.name}
                        </span>
                        <span className="font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                          {pct}%
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                        {formatMoney(item.value, { currency, hideAmounts: hide })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Liabilities Section */}
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 lg:col-span-7 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                Kewajiban & Cicilan ({wsLiabilities.length})
              </h2>
              <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                Dicatat terpisah dari rekening agar Net Worth akurat tanpa hitung ganda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (showLiabilityForm) {
                  resetLiabilityForm();
                } else {
                  setEditingLiability(null);
                  setShowLiabilityForm(true);
                }
              }}
              className="flex h-9 items-center gap-1 rounded-xl border border-[#DFD2BE] px-3 text-xs font-bold text-[#2A231D] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:text-[#F5EFE6]"
            >
              <Plus className="h-3.5 w-3.5" />
              {showLiabilityForm ? 'Tutup' : 'Kewajiban'}
            </button>
          </div>

          {showLiabilityForm && (
            <form
              onSubmit={handleSubmitLiability}
              className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl border border-[#DFD2BE] bg-white p-3.5 sm:grid-cols-2 dark:border-[#3E362E] dark:bg-[#1E1A16]"
            >
              <input
                type="text"
                required
                placeholder="Nama kewajiban (mis. Cicilan Motor)"
                value={liabName}
                onChange={(e) => setLiabName(e.target.value)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              />
              <input
                type="text"
                required
                placeholder="Pemberi pinjaman"
                value={liabCounterparty}
                onChange={(e) => setLiabCounterparty(e.target.value)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              />
              <input
                type="number"
                required
                min="1"
                placeholder="Pokok pinjaman (Rp)"
                value={liabPrincipal}
                onChange={(e) => setLiabPrincipal(e.target.value)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              />
              <select
                value={liabKind}
                onChange={(e) => setLiabKind(e.target.value as LiabilityKind)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              >
                <option value="personal_debt">Utang Pribadi</option>
                <option value="installment">Cicilan</option>
                <option value="loan">Pinjaman</option>
              </select>
              <input
                type="date"
                value={liabDueOn}
                onChange={(e) => setLiabDueOn(e.target.value)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              />
              <button
                type="submit"
                className="h-10 rounded-xl bg-[#B43D36] text-xs font-bold text-white"
              >
                {editingLiability ? 'Simpan Perubahan' : 'Simpan Kewajiban'}
              </button>
            </form>
          )}

          {wsLiabilities.length === 0 ? (
            <div className="mt-5 flex flex-col items-center rounded-2xl bg-[#FBF3E4]/70 py-8 text-center dark:bg-[#1E1A16]">
              <Wallet className="h-7 w-7 text-[#237A4B] dark:text-[#76E0A6]" />
              <p className="mt-2 text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                Bebas kewajiban saat ini
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {wsLiabilities.map((liab) => {
                const remCents = nw.liabilityBalances[liab.id] ?? 0;
                const principalCents = Number(liab.principal) * 100;
                const paidPct =
                  principalCents > 0
                    ? Math.min(100, Math.round(((principalCents - remCents) / principalCents) * 100))
                    : 0;
                return (
                  <div
                    key={liab.id}
                    className="rounded-2xl border border-[#EFE5D5] bg-white p-4 dark:border-[#3A322A] dark:bg-[#221E1A]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                          {liab.name}
                        </p>
                        <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                          Pemberi: {liab.counterparty}
                          {liab.dueOn ? ` · Jatuh tempo ${liab.dueOn}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-base font-bold text-[#B43D36] tabular-nums dark:text-[#F48A84]">
                          Sisa {formatMoney(centsToDecimal(remCents), { currency, hideAmounts: hide })}
                        </p>
                        <p className="text-[11px] font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                          dari {formatMoney(liab.principal, { currency, hideAmounts: hide })} ({paidPct}% lunas)
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#F3E9D8] dark:bg-[#1E1A16]">
                      <div
                        className="h-full rounded-full bg-[#237A4B]"
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditLiability(liab)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DFD2BE] px-2.5 text-xs font-semibold text-[#4A4036] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:text-[#D4C9BC]"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        {confirmDeleteLiabId === liab.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteLiability(liab.id);
                              setConfirmDeleteLiabId(null);
                            }}
                            className="h-8 rounded-lg bg-[#B43D36] px-2.5 text-xs font-bold text-white"
                          >
                            Hapus?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLiabId(liab.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DFD2BE] px-2.5 text-xs font-semibold text-[#B43D36] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:text-[#F48A84]"
                          >
                            <Trash2 className="h-3 w-3" />
                            Hapus
                          </button>
                        )}
                      </div>

                      {remCents > 0 && wsAccounts.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            openRecordSheet({
                              mode: 'manual',
                              type: 'expense',
                              amount: liab.installmentAmount || centsToDecimal(remCents),
                              categoryId: debtPayCategory?.id || null,
                              liabilityId: liab.id,
                              description: `Bayar cicilan ${liab.name}`,
                            })
                          }
                          className="flex h-9 items-center gap-1.5 rounded-xl bg-[#1F8A8A]/14 px-3 text-xs font-bold text-[#146E6E] hover:bg-[#1F8A8A]/20 dark:text-[#5CD6D6]"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Bayar Cicilan
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {nw.investmentsProfitCents !== 0 && (
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#CDEEDD]/50 px-4 py-3 text-xs dark:bg-[#1F3A2E]/50">
              <div className="flex items-center gap-2 font-medium text-[#185133] dark:text-[#8BE8B5]">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>
                  Untung/rugi investasi belum terealisasi:{' '}
                  <strong className="font-mono tabular-nums">
                    {formatMoney(centsToDecimal(nw.investmentsProfitCents), {
                      currency,
                      hideAmounts: hide,
                      showSign: true,
                    })}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('investments')}
                className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]"
              >
                Kelola
              </button>
            </div>
          )}
        </section>
      </div>
      {/* Account Delete / Archive Modal */}
      {(() => {
        const targetAcc = deleteModalAccId
          ? wsAccounts.find((a) => a.id === deleteModalAccId) || null
          : null;
        if (!targetAcc) return null;
        const balCents = nw.accountBalances[targetAcc.id] ?? 0;
        const txCount = wsTxs.filter(
          (t) => t.accountId === targetAcc.id || t.toAccountId === targetAcc.id
        ).length;
        const hasBalance = balCents !== 0;
        const hasHistory = txCount > 0;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Hapus atau arsipkan rekening"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-md rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 shadow-2xl dark:border-[#3E362E] dark:bg-[#2A2520]">
              <h3 className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                Kelola Penghapusan: {targetAcc.name}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                Saldo saat ini:{' '}
                <strong className="font-mono">
                  {formatMoney(centsToDecimal(balCents), { currency, hideAmounts: hide })}
                </strong>{' '}
                · Transaksi tercatat: <strong>{txCount}</strong>
              </p>

              {hasBalance ? (
                <div className="mt-4 rounded-2xl border border-[#D4AF49] bg-[#FFF8E1] p-3.5 text-xs font-semibold text-[#5A3F00] dark:border-[#6A541A] dark:bg-[#332A16] dark:text-[#FFE9A8]">
                  Aset ini masih memiliki saldo. Kosongkan atau transfer saldo ke rekening lain
                  terlebih dahulu sebelum menghapus atau mengarsipkan.
                </div>
              ) : hasHistory ? (
                <div className="mt-4 rounded-2xl border border-[#177373]/30 bg-[#E6F4F6] p-3.5 text-xs font-medium text-[#143D3F] dark:bg-[#192C30] dark:text-[#B9E2E2]">
                  Aset ini memiliki riwayat transaksi. Untuk mencegah transaksi kehilangan referensi,
                  histori tidak dihapus otomatis. Anda dapat <strong>mengarsipkan</strong> rekening
                  ini.
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#4A4036] dark:text-[#D4C9BC]">
                  Rekening ini belum memiliki transaksi dan bersaldo Rp0 sehingga aman dihapus
                  langsung.
                </p>
              )}

              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteModalAccId(null)}
                  className="h-10 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                >
                  Tutup
                </button>
                {!hasBalance && hasHistory && (
                  <button
                    type="button"
                    onClick={async () => {
                      await archiveAccount(targetAcc.id);
                      setDeleteModalAccId(null);
                    }}
                    className="h-10 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C]"
                  >
                    Arsipkan Rekening
                  </button>
                )}
                {!hasBalance && !hasHistory && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAccount(targetAcc.id);
                      setDeleteModalAccId(null);
                    }}
                    className="h-10 rounded-xl bg-[#B43D36] px-4 text-xs font-bold text-white hover:bg-[#94312B]"
                  >
                    Hapus Permanen
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Account Detail Modal */}
      {(() => {
        const targetAcc = detailAccountId
          ? wsAccounts.find((a) => a.id === detailAccountId) || null
          : null;
        if (!targetAcc) return null;
        const summary = computeAccountSummaryAndTimeline(targetAcc, wsTxs);
        const totalLiquid = Math.max(
          0,
          wsAccounts.reduce((acc, a) => acc + Math.max(0, nw.accountBalances[a.id] ?? 0), 0)
        );
        const sharePct =
          totalLiquid > 0 && summary.balanceCents > 0
            ? Math.round((summary.balanceCents / totalLiquid) * 100)
            : 0;
        const tickColor = state.profile.darkMode ? '#D4C9BC' : '#4A4036';

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Detail aset ${targetAcc.name}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] shadow-2xl dark:border-[#3E362E] dark:bg-[#2A2520]">
              <div className="flex items-center justify-between gap-3 border-b border-[#EDE1CE] px-6 py-4 dark:border-[#3A322A]">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-[#2A231D]"
                    style={{ backgroundColor: targetAcc.color }}
                  >
                    <DynamicIcon name={targetAcc.icon} className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                      {targetAcc.name}
                    </h3>
                    <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                      {targetAcc.description || 'Detail saldo, distribusi, dan riwayat transaksi'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailAccountId(null)}
                  className="h-9 rounded-xl border border-[#DFD2BE] bg-white px-3.5 text-xs font-bold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                >
                  Tutup
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-[#EFE5D5] bg-white p-3.5 dark:border-[#3A322A] dark:bg-[#1E1A16]">
                    <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                      Saldo Saat Ini
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                      {formatMoney(centsToDecimal(summary.balanceCents), { currency, hideAmounts: hide })}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#EFE5D5] bg-white p-3.5 dark:border-[#3A322A] dark:bg-[#1E1A16]">
                    <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                      Total Masuk
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#237A4B] tabular-nums dark:text-[#76E0A6]">
                      {formatMoney(centsToDecimal(summary.inflowCents), { currency, hideAmounts: hide })}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#EFE5D5] bg-white p-3.5 dark:border-[#3A322A] dark:bg-[#1E1A16]">
                    <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                      Total Keluar
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#B43D36] tabular-nums dark:text-[#F48A84]">
                      {formatMoney(centsToDecimal(summary.outflowCents), { currency, hideAmounts: hide })}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#EFE5D5] bg-white p-3.5 dark:border-[#3A322A] dark:bg-[#1E1A16]">
                    <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                      Distribusi Saldo
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#146E6E] tabular-nums dark:text-[#5CD6D6]">
                      {sharePct}%
                    </p>
                  </div>
                </div>

                {summary.timeline.length > 0 && (
                  <div className="rounded-2xl border border-[#EFE5D5] bg-white p-4 dark:border-[#3A322A] dark:bg-[#1E1A16]">
                    <p className="text-xs font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                      Grafik Perkembangan Saldo
                    </p>
                    <div className="mt-3 h-44 w-full min-w-0">
                      <ResponsiveContainer width="100%" height={176}>
                        <AreaChart data={summary.timeline}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#9C8E7E" opacity={0.35} />
                          <XAxis dataKey="date" tick={{ fontSize: 10, fill: tickColor }} />
                          <YAxis
                            tick={{ fontSize: 10, fill: tickColor }}
                            tickFormatter={(v) => formatMoney(Number(v), { compact: true, hideAmounts: hide })}
                          />
                          <Tooltip
                            formatter={(v) => formatMoney(Number(v) || 0, { currency, hideAmounts: hide })}
                            contentStyle={{
                              backgroundColor: '#2A2520',
                              border: '1px solid #4A4036',
                              borderRadius: 12,
                              color: '#FFFAF0',
                              fontSize: 12,
                            }}
                          />
                          <Area
                            type="monotone"
                            dataKey="balance"
                            stroke="#177373"
                            fill="#C7EAF0"
                            fillOpacity={0.55}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                    Riwayat Transaksi ({summary.accountTransactions.length})
                  </p>
                  {summary.accountTransactions.length === 0 ? (
                    <p className="mt-2 rounded-2xl bg-[#FBF3E4]/70 py-6 text-center text-xs font-medium text-[#5E5247] dark:bg-[#1E1A16] dark:text-[#C7BCAE]">
                      Belum ada transaksi pada rekening ini.
                    </p>
                  ) : (
                    <div className="mt-2 divide-y divide-[#F0E6D6] rounded-2xl border border-[#EFE5D5] bg-white dark:divide-[#342E28] dark:border-[#3A322A] dark:bg-[#1E1A16]">
                      {summary.accountTransactions.slice(0, 20).map((tx) => {
                        const isIn =
                          tx.type === 'income' ||
                          tx.type === 'owner_contribution' ||
                          (tx.type === 'transfer' && tx.toAccountId === targetAcc.id);
                        return (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                                {tx.description || tx.type}
                              </p>
                              <p className="text-[11px] text-[#5E5247] dark:text-[#C7BCAE]">
                                {tx.occurredOn}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  isIn
                                    ? 'text-[#237A4B] dark:text-[#76E0A6]'
                                    : 'text-[#B43D36] dark:text-[#F48A84]'
                                }`}
                              >
                                {isIn ? '+' : '-'}
                                {formatMoney(tx.amount, { currency, hideAmounts: hide })}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailAccountId(null);
                                  openRecordSheet({ mode: 'manual', editTransaction: tx });
                                }}
                                aria-label={`Edit transaksi ${tx.description}`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] dark:text-[#C7BCAE]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
