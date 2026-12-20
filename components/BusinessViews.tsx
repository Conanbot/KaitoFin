'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  CheckCircle2,
  CreditCard,
  FileText,
  Info,
  MessageCircle,
  Package,
  Plus,
  Printer,
  Users,
} from 'lucide-react';
import { useKaitoFin } from './KaitoFinProvider';
import {
  centsToDecimal,
  formatMoney,
  getPeriodDateRange,
  parseMoneyToCents,
  summarizePeriodTransactions,
} from '@/lib/finance';
import {
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
  getTodayJakarta,
  normalizeWhatsappNumber,
} from '@/lib/seed-data';
import type { Invoice } from '@/lib/types';

export function BusinessUpgradeGate() {
  const { state } = useKaitoFin();
  const [selectedPlan, setSelectedPlan] = useState<'pro_monthly' | 'pro_yearly'>('pro_monthly');
  const prices = state.appSettings.plan_prices;
  const adminWaNormalized = normalizeWhatsappNumber(state.appSettings.admin_whatsapp);
  const adminWaDisplay = formatWhatsappDisplay(adminWaNormalized);

  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-[#CFE3EE] bg-[#F7FBFD] p-6 sm:p-8 dark:border-[#253742] dark:bg-[#1C2A32]">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#177373] text-white">
        <Briefcase className="h-6 w-6" />
      </div>
      <h2 className="mt-4 font-display text-2xl font-extrabold text-[#142630] dark:text-[#EAF5FA]">
        Mode Bisnis KaitoFin Pro
      </h2>
      <p className="mt-2 text-sm text-[#2F4A58] dark:text-[#CBE0EB]">
        Pisahkan keuangan usaha kecil dari uang pribadi. Kelola transaksi bisnis (termasuk setor modal & prive),
        pelanggan, produk/jasa, invoice siap cetak, laporan Laba Rugi (P&L) berbasis kas, serta pemakaian AI tanpa batas kuota.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setSelectedPlan('pro_monthly')}
          className={`rounded-2xl border p-4 text-left transition-all ${
            selectedPlan === 'pro_monthly'
              ? 'border-[#177373] bg-[#177373]/10 ring-1 ring-[#177373]'
              : 'border-[#CFE3EE] bg-white dark:border-[#2B404D] dark:bg-[#162026]'
          }`}
        >
          <p className="text-xs font-semibold text-[#2F4A58] dark:text-[#CBE0EB]">Pro Bulanan</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#142630] tabular-nums dark:text-white">
            {formatMoney(prices.pro_monthly)}
            <span className="text-xs font-normal text-[#2F4A58] dark:text-[#CBE0EB]">/bulan</span>
          </p>
          <p className="mt-2 text-xs text-[#2F4A58] dark:text-[#CBE0EB]">
            Durasi 1 bulan · Pembayaran Midtrans (IDR)
          </p>
        </button>
        <button
          type="button"
          onClick={() => setSelectedPlan('pro_yearly')}
          className={`rounded-2xl border p-4 text-left transition-all ${
            selectedPlan === 'pro_yearly'
              ? 'border-[#177373] bg-[#177373]/10 ring-1 ring-[#177373]'
              : 'border-[#CFE3EE] bg-white dark:border-[#2B404D] dark:bg-[#162026]'
          }`}
        >
          <p className="text-xs font-semibold text-[#146E6E] dark:text-[#63D6D6]">
            Pro Tahunan · Hemat ± 2 Bulan
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#142630] tabular-nums dark:text-white">
            {formatMoney(prices.pro_yearly)}
            <span className="text-xs font-normal text-[#2F4A58] dark:text-[#CBE0EB]">/tahun</span>
          </p>
          <p className="mt-2 text-xs text-[#2F4A58] dark:text-[#CBE0EB]">
            Durasi 12 bulan · Pembayaran Midtrans (IDR)
          </p>
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          href={`/checkout?plan=${selectedPlan}`}
          className="flex h-11 items-center gap-2 rounded-xl bg-[#177373] px-5 text-sm font-bold text-white hover:bg-[#125C5C]"
        >
          <CreditCard className="h-4 w-4" />
          Bayar & Aktifkan Pro (Midtrans)
        </Link>
        <Link
          href="/payment/status"
          className="text-xs font-bold text-[#146E6E] underline dark:text-[#5CD6D6]"
        >
          Riwayat Pembayaran
        </Link>
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-[#2F4A58] dark:text-[#CBE0EB]">
        <MessageCircle className="h-3.5 w-3.5 shrink-0 text-[#177373] dark:text-[#63D6D6]" />
        <span>
          Butuh bantuan?{' '}
          <a
            href={buildAdminWhatsappUrl(adminWaNormalized)}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-[#146E6E] underline dark:text-[#63D6D6]"
          >
            Hubungi Admin WA ({adminWaDisplay})
          </a>
        </span>
      </p>
    </div>
  );
}

export function BusinessDashboardView() {
  const { state, isProActive, periodPreset, openRecordSheet, setActiveView } = useKaitoFin();
  if (!isProActive) return <BusinessUpgradeGate />;

  const bizWs = state.workspaces.find((w) => w.type === 'business');
  const wsId = bizWs?.id || state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;
  const today = getTodayJakarta();
  const range = getPeriodDateRange(periodPreset, today, state.profile.monthStartDay);

  const bizTxs = state.transactions.filter((t) => t.workspaceId === wsId && !t.deletedAt);
  const summary = summarizePeriodTransactions(bizTxs, range.start, range.end);
  const bizInvoices = state.invoices.filter((i) => i.workspaceId === wsId);
  const receivablesCents = bizInvoices
    .filter((i) => i.status === 'sent' || i.status === 'overdue')
    .reduce((acc, i) => acc + parseMoneyToCents(i.total), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#CFE3EE] bg-[#F7FBFD] p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
        <div>
          <h2 className="font-display text-lg font-extrabold text-[#142630] dark:text-[#EAF5FA]">
            {state.businessProfile?.businessName || 'Workspace Bisnis Anda'}
          </h2>
          <p className="text-xs text-[#2F4A58] dark:text-[#CBE0EB]">
            {state.businessProfile?.businessType || 'UMKM'} · Data terpisah total dari Keuangan Pribadi
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => openRecordSheet({ mode: 'manual', type: 'income' })}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1F8A8A] px-4 text-xs font-semibold text-white hover:bg-[#176E6E]"
          >
            <Plus className="h-4 w-4" />
            Catat Penjualan
          </button>
          <button
            type="button"
            onClick={() => setActiveView('business-invoices')}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-[#BBD4E2] bg-white px-4 text-xs font-semibold text-[#142630] dark:border-[#2B404D] dark:bg-[#162026] dark:text-white"
          >
            <FileText className="h-4 w-4" />
            Buat Invoice
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-[#CFE3EE] bg-white p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
          <p className="text-xs font-semibold text-[#2F4A58] dark:text-[#CBE0EB]">Pendapatan ({range.label})</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#2E8558] tabular-nums dark:text-[#6FCF9B]">
            {formatMoney(centsToDecimal(summary.incomeCents), { currency, hideAmounts: hide })}
          </p>
        </div>
        <div className="rounded-3xl border border-[#CFE3EE] bg-white p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
          <p className="text-xs font-semibold text-[#2F4A58] dark:text-[#CBE0EB]">Biaya Usaha</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#B8433B] tabular-nums dark:text-[#F09A92]">
            {formatMoney(centsToDecimal(summary.expenseCents), { currency, hideAmounts: hide })}
          </p>
        </div>
        <div className="rounded-3xl border border-[#CFE3EE] bg-white p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
          <p className="text-xs font-semibold text-[#2F4A58] dark:text-[#CBE0EB]">Laba Bersih (Basis Kas)</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#176E6E] tabular-nums dark:text-[#63D6D6]">
            {formatMoney(centsToDecimal(summary.netCents), { currency, hideAmounts: hide })}
          </p>
        </div>
        <div className="rounded-3xl border border-[#CFE3EE] bg-white p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
          <p className="text-xs font-semibold text-[#2F4A58] dark:text-[#CBE0EB]">Piutang Invoice</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#8A5C00] tabular-nums dark:text-[#F0C15A]">
            {formatMoney(centsToDecimal(receivablesCents), { currency, hideAmounts: hide })}
          </p>
        </div>
      </section>

      <div className="flex items-start gap-2 rounded-2xl bg-[#E1F0F7] p-3.5 text-xs text-[#223F4D] dark:bg-[#1C2A32] dark:text-[#CBE0EB]">
        <Info className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          Ringkasan bisnis ini menggunakan metode basis kas sederhana untuk membantu pemilik UMKM memantau arus kas.
          Bukan laporan akuntansi atau perpajakan resmi.
        </span>
      </div>

      {/* Recent Business Activity: Invoices + Ledger */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-[#CFE3EE] bg-white p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#142630] dark:text-[#EAF5FA]">
              Invoice Terbaru
            </h3>
            <button
              type="button"
              onClick={() => setActiveView('business-invoices')}
              className="text-xs font-semibold text-[#176E6E] hover:underline dark:text-[#63D6D6]"
            >
              Kelola Invoice
            </button>
          </div>
          {bizInvoices.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#2F4A58] dark:text-[#CBE0EB]">
              Belum ada invoice bisnis. Buat invoice pertama Anda.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {bizInvoices.slice(0, 4).map((inv) => {
                const cust = state.customers.find((c) => c.id === inv.customerId);
                return (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E1F0F7] bg-[#F7FBFD] px-3.5 py-3 dark:border-[#253742] dark:bg-[#162026]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#142630] dark:text-[#EAF5FA]">
                        {inv.number} · {cust?.name || 'Pelanggan'}
                      </p>
                      <p className="text-xs text-[#2F4A58] dark:text-[#CBE0EB]">
                        Jatuh tempo {inv.dueOn}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-bold text-[#142630] tabular-nums dark:text-[#EAF5FA]">
                        {formatMoney(inv.total, { currency, hideAmounts: hide })}
                      </p>
                      <span
                        className={`text-[11px] font-semibold ${
                          inv.status === 'paid'
                            ? 'text-[#2E8558] dark:text-[#6FCF9B]'
                            : inv.status === 'overdue'
                              ? 'text-[#B8433B] dark:text-[#F09A92]'
                              : 'text-[#8A5C00] dark:text-[#F0C15A]'
                        }`}
                      >
                        {inv.status === 'paid' ? 'Lunas' : inv.status === 'overdue' ? 'Jatuh Tempo' : 'Menunggu Bayar'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-[#CFE3EE] bg-white p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#142630] dark:text-[#EAF5FA]">
              Transaksi Bisnis Terbaru
            </h3>
            <button
              type="button"
              onClick={() => setActiveView('business-transactions')}
              className="text-xs font-semibold text-[#176E6E] hover:underline dark:text-[#63D6D6]"
            >
              Lihat Semua
            </button>
          </div>
          {bizTxs.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#2F4A58] dark:text-[#CBE0EB]">
              Belum ada transaksi bisnis pada periode ini.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {bizTxs
                .slice()
                .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
                .slice(0, 4)
                .map((tx) => {
                  const cat = state.categories.find((c) => c.id === tx.categoryId);
                  const isIn = tx.type === 'income' || tx.type === 'owner_contribution';
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E1F0F7] bg-[#F7FBFD] px-3.5 py-3 dark:border-[#253742] dark:bg-[#162026]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#142630] dark:text-[#EAF5FA]">
                          {tx.description || cat?.name || 'Transaksi Bisnis'}
                        </p>
                        <p className="text-xs text-[#2F4A58] dark:text-[#CBE0EB]">
                          {tx.occurredOn} · {cat?.name || tx.type}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                          isIn ? 'text-[#2E8558] dark:text-[#6FCF9B]' : 'text-[#B8433B] dark:text-[#F09A92]'
                        }`}
                      >
                        {isIn ? '+' : '-'}
                        {formatMoney(tx.amount, { currency, hideAmounts: hide })}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function BusinessInvoicesView() {
  const { state, isProActive, addBusinessInvoice, markInvoicePaid } = useKaitoFin();
  const bizWs = state.workspaces.find((w) => w.type === 'business');
  const wsId = bizWs?.id || state.activeWorkspaceId;
  const hide = state.profile.hideAmounts;
  const currency = state.profile.defaultCurrency;

  const [customerId, setCustomerId] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemPrice, setItemPrice] = useState('');
  const [dueOn, setDueOn] = useState('2026-12-30');
  const [previewInv, setPreviewInv] = useState<Invoice | null>(null);

  if (!isProActive) return <BusinessUpgradeGate />;

  const customers = state.customers.filter((c) => c.workspaceId === wsId);
  const invoices = state.invoices.filter((i) => i.workspaceId === wsId);
  const bizAcc = state.accounts.find((a) => a.workspaceId === wsId && a.isActive);
  const custMap = Object.fromEntries(customers.map((c) => [c.id, c]));

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCust = customerId || customers[0]?.id;
    const qty = Math.max(1, Number(itemQty));
    const price = Number(itemPrice);
    if (!targetCust || !itemDesc.trim() || price <= 0) return;

    const totalCents = Math.round(qty * price * 100);
    const totalDec = centsToDecimal(totalCents);
    const prefix = state.businessProfile?.invoicePrefix || 'KF-INV';
    const nextNo = String((state.businessProfile?.nextInvoiceNo || invoices.length + 1)).padStart(4, '0');

    await addBusinessInvoice({
      customerId: targetCust,
      number: `${prefix}-${nextNo}`,
      issuedOn: getTodayJakarta(),
      dueOn,
      subtotal: totalDec,
      discount: '0.00',
      tax: '0.00',
      total: totalDec,
      items: [
        {
          description: itemDesc.trim(),
          qty,
          unitPrice: centsToDecimal(Math.round(price * 100)),
          lineTotal: totalDec,
        },
      ],
      notes: 'Terima kasih atas kerja samanya.',
    });
    setItemDesc('');
    setItemPrice('');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#CFE3EE] bg-white p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
        <h2 className="font-display text-base font-bold text-[#142630] dark:text-[#EAF5FA]">
          Buat Invoice Baru
        </h2>
        <form onSubmit={handleCreateInvoice} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-5">
          <select
            value={customerId || customers[0]?.id || ''}
            onChange={(e) => setCustomerId(e.target.value)}
            className="h-11 rounded-xl border border-[#CFE3EE] bg-[#F7FBFD] px-3 text-sm text-[#142630] dark:border-[#2B404D] dark:bg-[#162026] dark:text-[#EAF5FA]"
          >
            {customers.length === 0 ? (
              <option value="">Tambah pelanggan dulu</option>
            ) : (
              customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))
            )}
          </select>
          <input
            type="text"
            required
            placeholder="Deskripsi item/jasa"
            value={itemDesc}
            onChange={(e) => setItemDesc(e.target.value)}
            className="h-11 rounded-xl border border-[#CFE3EE] bg-[#F7FBFD] px-3 text-sm text-[#142630] sm:col-span-2 dark:border-[#2B404D] dark:bg-[#162026] dark:text-[#EAF5FA]"
          />
          <input
            type="number"
            required
            min="1"
            placeholder="Harga satuan (Rp)"
            value={itemPrice}
            onChange={(e) => setItemPrice(e.target.value)}
            className="h-11 rounded-xl border border-[#CFE3EE] bg-[#F7FBFD] px-3 font-mono text-sm text-[#142630] dark:border-[#2B404D] dark:bg-[#162026] dark:text-[#EAF5FA]"
          />
          <input
            type="date"
            value={dueOn}
            onChange={(e) => setDueOn(e.target.value)}
            className="h-11 rounded-xl border border-[#CFE3EE] bg-[#F7FBFD] px-3 text-sm text-[#142630] dark:border-[#2B404D] dark:bg-[#162026] dark:text-[#EAF5FA]"
          />
          <div className="sm:col-span-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#2F4A58] dark:text-[#CBE0EB]">
              <span>Qty:</span>
              <input
                type="number"
                min="1"
                value={itemQty}
                onChange={(e) => setItemQty(e.target.value)}
                className="h-9 w-16 rounded-lg border border-[#CFE3EE] bg-[#F7FBFD] px-2 font-mono text-sm text-[#142630] dark:border-[#2B404D] dark:bg-[#162026] dark:text-[#EAF5FA]"
              />
            </div>
            <button
              type="submit"
              disabled={customers.length === 0}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1F8A8A] px-5 text-xs font-semibold text-white hover:bg-[#176E6E] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Terbitkan Invoice
            </button>
          </div>
        </form>
      </section>

      <div className="space-y-3">
        {invoices.length === 0 ? (
          <p className="rounded-3xl border border-[#CFE3EE] bg-white py-8 text-center text-sm text-[#2F4A58] dark:border-[#253742] dark:bg-[#1C2A32] dark:text-[#CBE0EB]">
            Belum ada invoice bisnis. Tambahkan pelanggan lalu terbitkan invoice pertama Anda.
          </p>
        ) : (
          invoices.map((inv) => {
            const cust = custMap[inv.customerId];
            return (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#CFE3EE] bg-white p-4 dark:border-[#253742] dark:bg-[#1C2A32]"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-[#176E6E] dark:text-[#63D6D6]">
                    {inv.number} · {inv.status === 'paid' ? 'Lunas' : 'Menunggu Pembayaran'}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#142630] dark:text-white">
                    {cust?.name || 'Pelanggan'}
                  </p>
                  <p className="text-xs text-[#2F4A58] dark:text-[#CBE0EB]">
                    Terbit {inv.issuedOn} · Jatuh tempo {inv.dueOn}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-base font-bold text-[#142630] tabular-nums dark:text-white">
                    {formatMoney(inv.total, { currency, hideAmounts: hide })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewInv(inv)}
                    className="flex h-9 items-center gap-1 rounded-xl border border-[#CFE3EE] px-3 text-xs font-semibold text-[#142630] dark:border-[#2B404D] dark:text-white"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    PDF / Cetak
                  </button>
                  {inv.status !== 'paid' && bizAcc && (
                    <button
                      type="button"
                      onClick={() => markInvoicePaid(inv.id, bizAcc.id)}
                      className="flex h-9 items-center gap-1 rounded-xl bg-[#237A4B] px-3.5 text-xs font-semibold text-white hover:bg-[#1B603B]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Tandai Lunas
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Printable Invoice Preview Modal */}
      {previewInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 text-[#142630] shadow-2xl">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <h3 className="font-display text-xl font-extrabold">
                  {state.businessProfile?.businessName || 'KaitoFin Bisnis'}
                </h3>
                <p className="text-xs text-[#2F4A58]">{state.businessProfile?.address}</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-sm font-bold text-[#176E6E]">{previewInv.number}</p>
                <p className="text-xs text-[#2F4A58]">Status: {previewInv.status.toUpperCase()}</p>
              </div>
            </div>
            <div className="mt-4 text-xs">
              <p className="font-semibold">Kepada: {custMap[previewInv.customerId]?.name}</p>
              <p className="text-[#2F4A58]">
                Tanggal: {previewInv.issuedOn} · Jatuh Tempo: {previewInv.dueOn}
              </p>
            </div>
            <div className="mt-4 divide-y border-y py-2 text-xs">
              {previewInv.items.map((it, idx) => (
                <div key={idx} className="flex justify-between py-2">
                  <span>
                    {it.description} ({it.qty}x)
                  </span>
                  <span className="font-mono font-semibold">{formatMoney(it.lineTotal)}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-between font-mono text-base font-bold">
              <span>TOTAL</span>
              <span>{formatMoney(previewInv.total)}</span>
            </div>
            <div className="mt-6 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setPreviewInv(null)}
                className="h-10 rounded-xl border border-[#BBD4E2] px-4 text-xs font-semibold text-[#142630]"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-[#1F8A8A] px-4 text-xs font-semibold text-white"
              >
                <Printer className="h-4 w-4" />
                Cetak / Simpan PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function BusinessDirectoryView({ kind }: { kind: 'customers' | 'products' }) {
  const { state, isProActive, addBusinessCustomer, addBusinessProduct } = useKaitoFin();
  const bizWs = state.workspaces.find((w) => w.type === 'business');
  const wsId = bizWs?.id || state.activeWorkspaceId;

  const [name, setName] = useState('');
  const [secondary, setSecondary] = useState('');
  const [tertiary, setTertiary] = useState('');

  if (!isProActive) return <BusinessUpgradeGate />;

  const customers = state.customers.filter((c) => c.workspaceId === wsId);
  const products = state.products.filter((p) => p.workspaceId === wsId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (kind === 'customers') {
      await addBusinessCustomer({
        name: name.trim(),
        phone: secondary.trim() || null,
        address: tertiary.trim() || null,
      });
    } else {
      await addBusinessProduct({
        name: name.trim(),
        sellPrice: centsToDecimal(Math.round(Math.max(0, Number(secondary)) * 100)),
        costPrice: centsToDecimal(Math.round(Math.max(0, Number(tertiary)) * 100)),
        category: 'Produk/Jasa',
      });
    }
    setName('');
    setSecondary('');
    setTertiary('');
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#CFE3EE] bg-white p-5 dark:border-[#253742] dark:bg-[#1C2A32]">
        <h2 className="font-display text-base font-bold text-[#142630] dark:text-white">
          {kind === 'customers' ? 'Tambah Pelanggan' : 'Tambah Produk / Jasa'}
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder={kind === 'customers' ? 'Nama pelanggan / klien' : 'Nama produk atau jasa'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-xl border border-[#CFE3EE] bg-[#F7FBFD] px-3 text-sm text-[#142630] dark:border-[#2B404D] dark:bg-[#162026] dark:text-[#EAF5FA]"
          />
          <input
            type={kind === 'customers' ? 'text' : 'number'}
            placeholder={kind === 'customers' ? 'Nomor HP / WhatsApp' : 'Harga jual (Rp)'}
            value={secondary}
            onChange={(e) => setSecondary(e.target.value)}
            className="h-11 rounded-xl border border-[#CFE3EE] bg-[#F7FBFD] px-3 text-sm text-[#142630] dark:border-[#2B404D] dark:bg-[#162026] dark:text-[#EAF5FA]"
          />
          <input
            type={kind === 'customers' ? 'text' : 'number'}
            placeholder={kind === 'customers' ? 'Alamat singkat' : 'Modal / HPP (Rp)'}
            value={tertiary}
            onChange={(e) => setTertiary(e.target.value)}
            className="h-11 rounded-xl border border-[#CFE3EE] bg-[#F7FBFD] px-3 text-sm text-[#142630] dark:border-[#2B404D] dark:bg-[#162026] dark:text-[#EAF5FA]"
          />
          <button
            type="submit"
            className="h-11 rounded-xl bg-[#1F8A8A] text-xs font-bold text-white hover:bg-[#176E6E]"
          >
            Simpan
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {kind === 'customers'
          ? customers.map((c) => (
              <div
                key={c.id}
                className="flex items-center gap-3 rounded-2xl border border-[#CFE3EE] bg-white p-4 dark:border-[#253742] dark:bg-[#1C2A32]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C7EAF0] text-[#142630]">
                  <Users className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#142630] dark:text-white">{c.name}</p>
                  <p className="text-xs text-[#2F4A58] dark:text-[#CBE0EB]">
                    {c.phone || '-'} · {c.address || '-'}
                  </p>
                </div>
              </div>
            ))
          : products.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#CFE3EE] bg-white p-4 dark:border-[#253742] dark:bg-[#1C2A32]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CDEEDD] text-[#142630]">
                    <Package className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#142630] dark:text-white">{p.name}</p>
                    <p className="text-xs text-[#2F4A58] dark:text-[#CBE0EB]">
                      HPP {formatMoney(p.costPrice)}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-[#176E6E] tabular-nums dark:text-[#63D6D6]">
                  {formatMoney(p.sellPrice)}
                </span>
              </div>
            ))}
      </div>
    </div>
  );
}
