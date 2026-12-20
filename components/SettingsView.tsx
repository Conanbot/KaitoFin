'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  CreditCard,
  Crown,
  Eye,
  LogOut,
  MessageCircle,
  Moon,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useKaitoFin } from './KaitoFinProvider';
import { formatMoney } from '@/lib/finance';
import {
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
  normalizeWhatsappNumber,
} from '@/lib/seed-data';

export function SettingsView() {
  const {
    state,
    isProActive,
    updateProfileSettings,
    handleSignOut,
  } = useKaitoFin();

  const [selectedPlan, setSelectedPlan] = useState<'pro_monthly' | 'pro_yearly'>('pro_monthly');
  const [nameInput, setNameInput] = useState(state.profile.displayName);

  const prices = state.appSettings.plan_prices;
  const adminWaNormalized = normalizeWhatsappNumber(state.appSettings.admin_whatsapp);
  const adminWaDisplay = formatWhatsappDisplay(adminWaNormalized);

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Account & Cloud Sync */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
              Akun & Sinkronisasi Cloud SQL
            </h2>
            <p className="mt-0.5 text-xs text-[#5E5247] dark:text-[#D2C5B6]">
              Masuk sebagai <span className="font-semibold text-[#2A231D] dark:text-[#F3E9D8]">{state.profile.email}</span> · Data tersimpan aman di PostgreSQL Cloud SQL.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex h-10 items-center gap-2 rounded-xl border border-[#C2574F]/45 px-4 text-xs font-semibold text-[#B8433B] hover:bg-[#C2574F]/10 dark:text-[#F09A92]"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-[#F0E6D6] pt-4 dark:border-[#342E28]">
          <div className="flex-1 min-w-[200px]">
            <label htmlFor="display-name-input" className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
              Nama Tampilan
            </label>
            <input
              id="display-name-input"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
            />
          </div>
          <button
            type="button"
            onClick={() => updateProfileSettings({ displayName: nameInput.trim() || state.profile.displayName })}
            className="h-10 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-semibold text-[#2A231D] hover:border-[#1F8A8A] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
          >
            Simpan Nama
          </button>
        </div>
      </section>

      {/* Display & Format Preferences */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 space-y-4 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
          Tampilan & Periode Keuangan
        </h2>

        {/* Hide Amounts */}
        <div className="flex items-center justify-between gap-4 py-1">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C7EAF0] text-[#2A231D]">
              <Eye className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#2A231D] dark:text-[#F3E9D8]">
                Sembunyikan Nominal (Privasi)
              </p>
              <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
                Masker angka saldo menjadi Rp•••••• saat membuka aplikasi di tempat umum.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.profile.hideAmounts}
            aria-label="Sembunyikan nominal"
            onClick={() => updateProfileSettings({ hideAmounts: !state.profile.hideAmounts })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              state.profile.hideAmounts ? 'bg-[#1F8A8A]' : 'bg-[#D8C9B2] dark:bg-[#463D34]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                state.profile.hideAmounts ? 'translate-x-5' : ''
              }`}
            />
          </button>
        </div>

        {/* Dark Mode */}
        <div className="flex items-center justify-between gap-4 border-t border-[#F0E6D6] pt-4 dark:border-[#342E28]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFE9A8] text-[#2A231D]">
              <Moon className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#2A231D] dark:text-[#F3E9D8]">Mode Gelap</p>
              <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
                Palet espresso lembut yang nyaman di mata malam hari.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.profile.darkMode}
            aria-label="Aktifkan mode gelap"
            onClick={() => updateProfileSettings({ darkMode: !state.profile.darkMode })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              state.profile.darkMode ? 'bg-[#1F8A8A]' : 'bg-[#D8C9B2] dark:bg-[#463D34]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                state.profile.darkMode ? 'translate-x-5' : ''
              }`}
            />
          </button>
        </div>

        {/* Monthly Start Date */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#F0E6D6] pt-4 dark:border-[#342E28]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFD9B8] text-[#2A231D]">
              <Calendar className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#2A231D] dark:text-[#F3E9D8]">
                Tanggal Mulai Bulan (Gajian)
              </p>
              <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
                Cocok jika uang bulanan/gaji masuk tanggal 25. Laporan & anggaran mengikuti rentang ini.
              </p>
            </div>
          </div>
          <select
            aria-label="Tanggal mulai bulan"
            value={state.profile.monthStartDay}
            onChange={(e) => updateProfileSettings({ monthStartDay: Number(e.target.value) })}
            className="h-10 rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm font-semibold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
              <option key={day} value={day}>
                Tanggal {day}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* AI Quota Status */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CDEEDD] text-[#2A231D]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
                Kuota AI Harian (Scan Struk & Ketik Bebas)
              </h2>
              <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
                {state.aiQuota.unlimited
                  ? 'Paket Pro aktif: Pemakaian AI tanpa batas kuota harian.'
                  : `Terpakai ${state.aiQuota.used} dari ${state.aiQuota.limit} hari ini · Reset 00.00 WIB. Parser lokal tidak mengurangi kuota.`}
              </p>
            </div>
          </div>
          <span className="font-mono text-sm font-bold text-[#176E6E] dark:text-[#63D6D6]">
            {state.aiQuota.unlimited ? '∞' : `${state.aiQuota.used}/${state.aiQuota.limit}`}
          </span>
        </div>
      </section>

      {/* Subscription & Pro Upgrade via WhatsApp */}
      <section className="rounded-3xl border border-[#1F8A8A]/35 bg-[#FFFAF0] p-5 dark:bg-[#2A2520]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Crown className="h-5 w-5 text-[#C98B14]" />
            <div>
              <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
                Paket KaitoFin — {isProActive ? 'Pro Aktif' : 'Personal Gratis'}
              </h2>
              <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
                Keuangan pribadi 100% gratis selamanya. Upgrade Pro khusus untuk Mode Bisnis & AI tanpa kuota melalui pembayaran Midtrans (IDR).
              </p>
            </div>
          </div>
        </div>

        {!isProActive && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSelectedPlan('pro_monthly')}
                className={`rounded-2xl border p-4 text-left transition-all ${
                  selectedPlan === 'pro_monthly'
                    ? 'border-[#1F8A8A] bg-[#1F8A8A]/10 ring-1 ring-[#1F8A8A]'
                    : 'border-[#EDE1CE] bg-white dark:border-[#3A322A] dark:bg-[#1E1A16]'
                }`}
              >
                <p className="text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">Pro Bulanan</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#2A231D] dark:text-[#F3E9D8]">
                  {formatMoney(prices.pro_monthly)}
                  <span className="text-xs font-normal text-[#5E5247] dark:text-[#D2C5B6]">/bulan</span>
                </p>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPlan('pro_yearly')}
                className={`rounded-2xl border p-4 text-left transition-all ${
                  selectedPlan === 'pro_yearly'
                    ? 'border-[#1F8A8A] bg-[#1F8A8A]/10 ring-1 ring-[#1F8A8A]'
                    : 'border-[#EDE1CE] bg-white dark:border-[#3A322A] dark:bg-[#1E1A16]'
                }`}
              >
                <p className="text-xs font-semibold text-[#176E6E] dark:text-[#63D6D6]">
                  Pro Tahunan · Hemat ± 2 Bulan
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-[#2A231D] dark:text-[#F3E9D8]">
                  {formatMoney(prices.pro_yearly)}
                  <span className="text-xs font-normal text-[#5E5247] dark:text-[#D2C5B6]">/tahun</span>
                </p>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/checkout?plan=${selectedPlan}`}
                className="flex h-11 items-center gap-2 rounded-xl bg-[#177373] px-5 text-sm font-bold text-white hover:bg-[#125C5C]"
              >
                <CreditCard className="h-4 w-4" />
                Bayar & Aktifkan Pro (Midtrans)
              </Link>
              <Link
                href="/payment/status"
                className="inline-flex h-11 items-center rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
              >
                Status & Riwayat Pembayaran
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Help & Official Contact */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 space-y-3 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-[#2A231D] dark:text-[#F3E9D8]">
              Bantuan & Hubungi Admin
            </h2>
            <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
              WhatsApp resmi: {adminWaDisplay} · Hubungi kami jika membutuhkan bantuan.
            </p>
          </div>
          <a
            href={buildAdminWhatsappUrl(adminWaNormalized)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C]"
          >
            <MessageCircle className="h-4 w-4" />
            Hubungi Admin
          </a>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[#F0E6D6] pt-3 text-xs font-semibold dark:border-[#342E28]">
          <Link href="/product" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Produk & Layanan
          </Link>
          <Link href="/pricing" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Harga Paket
          </Link>
          <Link href="/terms" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Syarat & Ketentuan
          </Link>
          <Link href="/refund-policy" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Refund Policy
          </Link>
          <Link href="/privacy-policy" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Kebijakan Privasi
          </Link>
          <Link href="/contact" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Kontak
          </Link>
        </div>
      </section>

      {/* Privacy & Data Isolation */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex items-center gap-3">
          <Shield className="h-5 w-5 text-[#1F8A8A]" />
          <div>
            <h2 className="font-display text-sm font-bold text-[#2A231D] dark:text-[#F3E9D8]">
              Data & Privasi
            </h2>
            <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
              Bukan software akuntansi/pajak resmi. Data keuangan terisolasi per akun dan per workspace.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
