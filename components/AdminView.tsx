'use client';

import React, { useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useKaitoFin } from './KaitoFinProvider';
import { formatMoney } from '@/lib/finance';
import { formatWhatsappDisplay, normalizeWhatsappNumber } from '@/lib/seed-data';

export function AdminView() {
  const { state, activateSubscriptionRequest, updateAppSettings } = useKaitoFin();
  const [monthlyPrice, setMonthlyPrice] = useState(String(state.appSettings.plan_prices.pro_monthly));
  const [yearlyPrice, setYearlyPrice] = useState(String(state.appSettings.plan_prices.pro_yearly));
  const [waNumber, setWaNumber] = useState(state.appSettings.admin_whatsapp);
  const [freeLimit, setFreeLimit] = useState(String(state.appSettings.free_ai_daily_limit));
  const [midtransEnabled, setMidtransEnabled] = useState(Boolean(state.appSettings.midtrans_enabled));

  if (!state.profile.isAdmin) {
    return (
      <div className="rounded-3xl border border-[#C2574F]/35 bg-[#FFFAF0] p-6 text-center dark:bg-[#2A2520]">
        <p className="text-sm font-bold text-[#B8433B] dark:text-[#F09A92]">Akses Ditolak (403)</p>
        <p className="mt-1 text-xs text-[#5E5247] dark:text-[#D2C5B6]">
          Halaman ini hanya tersedia untuk akun Google admin resmi KaitoFin.
        </p>
      </div>
    );
  }

  const normalizedPreview = normalizeWhatsappNumber(waNumber);
  const formattedPreview = formatWhatsappDisplay(normalizedPreview);

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-2xl bg-[#C7EAF0]/60 p-4 text-xs text-[#144747] dark:bg-[#1C2A32] dark:text-[#CBE0EB]">
        <ShieldCheck className="h-5 w-5 shrink-0" />
        <div>
          <p className="font-bold">Prinsip Privasi Admin KaitoFin</p>
          <p className="mt-0.5">
            Akses panel ini dibatasi hanya untuk akun Google admin yang terdaftar (kaitostoree1412@gmail.com).
            Panel hanya menampilkan metadata langganan, permintaan upgrade WhatsApp, dan konfigurasi kuota AI —
            tanpa akses ke transaksi, saldo, atau foto struk pengguna.
          </p>
        </div>
      </div>

      {/* Upgrade Requests Queue */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
          Permintaan Upgrade Pro (Manual WhatsApp)
        </h2>
        {state.subscriptionRequests.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#5E5247] dark:text-[#D2C5B6]">
            Belum ada permintaan upgrade Pro yang masuk.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {state.subscriptionRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EFE5D5] bg-white p-4 dark:border-[#3A322A] dark:bg-[#221E1A]"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-[#176E6E] dark:text-[#63D6D6]">
                    {req.code} · {req.plan === 'pro_yearly' ? 'Pro Tahunan' : 'Pro Bulanan'} · {req.status.toUpperCase()}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#2A231D] dark:text-[#F3E9D8]">
                    {req.userEmail || 'Pengguna'}
                  </p>
                  <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
                    Tagihan {formatMoney(req.priceQuoted)}
                    {req.paymentRef ? ` · Ref: ${req.paymentRef}` : ''}
                  </p>
                </div>
                {req.status !== 'activated' && (
                  <button
                    type="button"
                    onClick={() => activateSubscriptionRequest(req.id, `WA-${req.code}`)}
                    className="flex h-10 items-center gap-1.5 rounded-xl bg-[#2E8558] px-4 text-xs font-semibold text-white hover:bg-[#236B46]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Aktifkan Pro
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Dynamic App Settings */}
      <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
          Konfigurasi Harga & Kuota AI (app_settings)
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const normalizedWa = normalizeWhatsappNumber(waNumber);
            setWaNumber(normalizedWa);
            updateAppSettings({
              plan_prices: {
                pro_monthly: Number(monthlyPrice) || 14900,
                pro_yearly: Number(yearlyPrice) || 149000,
              },
              admin_whatsapp: normalizedWa,
              free_ai_daily_limit: Math.max(1, Number(freeLimit) || 5),
              midtrans_enabled: midtransEnabled,
            });
          }}
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
              Harga Pro Bulanan (Rp)
            </label>
            <input
              type="number"
              value={monthlyPrice}
              onChange={(e) => setMonthlyPrice(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
              Harga Pro Tahunan (Rp)
            </label>
            <input
              type="number"
              value={yearlyPrice}
              onChange={(e) => setYearlyPrice(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
              Nomor WhatsApp Admin
            </label>
            <input
              type="text"
              value={waNumber}
              onChange={(e) => setWaNumber(e.target.value)}
              placeholder="085179564114 atau 6285179564114"
              className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
            />
            <p className="mt-1 text-[11px] text-[#5E5247] dark:text-[#D2C5B6]">
              Format tersimpan: <span className="font-mono font-semibold">{normalizedPreview}</span> (tampilan: {formattedPreview})
            </p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
              Batas AI Harian (Free)
            </label>
            <input
              type="number"
              min="1"
              max="50"
              value={freeLimit}
              onChange={(e) => setFreeLimit(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
            />
          </div>
          <label className="sm:col-span-2 flex items-center gap-2.5 rounded-xl border border-[#EDE1CE] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]">
            <input
              type="checkbox"
              checked={midtransEnabled}
              onChange={(e) => setMidtransEnabled(e.target.checked)}
              className="accent-[#177373]"
            />
            Aktifkan pembayaran online Midtrans Snap Embedded (pastikan Server Key & Client Key sudah terpasang di server)
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="h-11 rounded-xl bg-[#177373] px-5 text-xs font-bold text-white hover:bg-[#125C5C]"
            >
              Simpan Pengaturan Aplikasi
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
