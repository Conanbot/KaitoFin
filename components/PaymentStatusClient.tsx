'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CheckCircle2, Clock, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { auth, authFetch } from '@/src/lib/firebase';
import { formatMoney } from '@/lib/finance';
import type { PaymentRecord } from '@/lib/types';

const STATUS_LABELS: Record<PaymentRecord['status'], { label: string; className: string }> = {
  settlement: {
    label: 'Lunas / Terverifikasi',
    className: 'bg-[#CDEEDD] text-[#14593C] dark:bg-[#1E4735] dark:text-[#7CE0B5]',
  },
  pending: {
    label: 'Menunggu Pembayaran',
    className: 'bg-[#FFE9A8] text-[#5C4100] dark:bg-[#5E480F] dark:text-[#FFE9A8]',
  },
  expire: {
    label: 'Kedaluwarsa',
    className: 'bg-[#EFE5D5] text-[#4A4036] dark:bg-[#3A322A] dark:text-[#D4C9BC]',
  },
  deny: {
    label: 'Ditolak',
    className: 'bg-[#F8D3DE] text-[#8C251F] dark:bg-[#4A1F1D] dark:text-[#FFB3AE]',
  },
  cancel: {
    label: 'Dibatalkan',
    className: 'bg-[#EFE5D5] text-[#4A4036] dark:bg-[#3A322A] dark:text-[#D4C9BC]',
  },
  failure: {
    label: 'Gagal',
    className: 'bg-[#F8D3DE] text-[#8C251F] dark:bg-[#4A1F1D] dark:text-[#FFB3AE]',
  },
};

export function PaymentStatusClient() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('order_id') || '';

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<PaymentRecord | null>(null);
  const [history, setHistory] = useState<PaymentRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchStatus = useCallback(
    async (u: User) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const qs = orderId ? `?orderId=${encodeURIComponent(orderId)}` : '';
        const res = await authFetch(`/api/v1/payments/midtrans/status${qs}`, {}, u);
        const json = (await res.json().catch(() => ({}))) as {
          data?: { payment: PaymentRecord | null; history: PaymentRecord[] };
          error?: { message?: string };
        };
        if (!res.ok) {
          setErrorMsg(json.error?.message || 'Gagal memuat status pembayaran.');
          return;
        }
        setSelected(json.data?.payment || null);
        setHistory(json.data?.history || []);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat memeriksa status.');
      } finally {
        setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        fetchStatus(u);
      }
    });
    return () => unsub();
  }, [fetchStatus]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 sm:p-8 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
              Status & Riwayat Pembayaran
            </h1>
            <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Seluruh status diverifikasi langsung dari server backend KaitoFin (mata uang Rupiah / IDR).
            </p>
          </div>
          {user && (
            <button
              type="button"
              disabled={loading}
              onClick={() => fetchStatus(user)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] hover:bg-[#F3E9D8] disabled:opacity-55 dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Perbarui Status
            </button>
          )}
        </div>

        {!authReady || loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            <Loader2 className="h-4 w-4 animate-spin text-[#177373]" />
            <span>Memuat status pembayaran...</span>
          </div>
        ) : !user ? (
          <div className="mt-6 rounded-2xl border border-[#DFD2BE] bg-white p-6 text-center dark:border-[#3E362E] dark:bg-[#1E1A16]">
            <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Silakan masuk untuk melihat status pembayaran Anda
            </p>
            <Link
              href="/login?next=/payment/status"
              className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#177373] px-5 text-xs font-bold text-white"
            >
              Masuk dengan Google
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {errorMsg && (
              <p
                role="alert"
                className="rounded-xl border border-[#B43D36]/30 bg-[#B43D36]/10 p-3 text-xs font-semibold text-[#8C251F] dark:text-[#FFD1CE]"
              >
                {errorMsg}
              </p>
            )}

            {selected && (
              <div className="rounded-2xl border border-[#177373]/35 bg-white p-5 dark:bg-[#1E1A16]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {selected.status === 'settlement' ? (
                      <CheckCircle2 className="h-7 w-7 text-[#237A4B] dark:text-[#76E0A6]" />
                    ) : selected.status === 'pending' ? (
                      <Clock className="h-7 w-7 text-[#8A5C00] dark:text-[#FFE9A8]" />
                    ) : (
                      <XCircle className="h-7 w-7 text-[#B43D36] dark:text-[#F48A84]" />
                    )}
                    <div>
                      <p className="font-mono text-xs font-bold text-[#5E5247] dark:text-[#C7BCAE]">
                        {selected.orderId}
                      </p>
                      <p className="text-base font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                        {selected.plan === 'pro_yearly' ? 'KaitoFin Pro Tahunan' : 'KaitoFin Pro Bulanan'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_LABELS[selected.status].className}`}
                  >
                    {STATUS_LABELS[selected.status].label}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE5D5] pt-3 text-xs dark:border-[#342E28]">
                  <span className="font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                    Nominal: <strong className="font-mono">{formatMoney(selected.grossAmount)}</strong>
                  </span>
                  {selected.paymentType && (
                    <span className="text-[#5E5247] dark:text-[#C7BCAE]">
                      Metode: {selected.paymentType}
                    </span>
                  )}
                  {selected.status === 'settlement' && (
                    <Link
                      href="/"
                      className="inline-flex h-8 items-center rounded-xl bg-[#177373] px-3.5 text-xs font-bold text-white hover:bg-[#125C5C]"
                    >
                      Kembali ke Dashboard
                    </Link>
                  )}
                </div>
              </div>
            )}

            <div>
              <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                Riwayat Transaksi Langganan
              </h2>
              {history.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-dashed border-[#D8C9B2] py-8 text-center text-xs font-medium text-[#5E5247] dark:border-[#463D34] dark:text-[#C7BCAE]">
                  Belum ada riwayat pembayaran online untuk akun ini.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-2xl border border-[#EFE5D5] bg-white dark:border-[#3A322A] dark:bg-[#1E1A16]">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead className="border-b border-[#EFE5D5] bg-[#FBF3E4]/70 text-[#4A4036] dark:border-[#342E28] dark:bg-[#2A2520] dark:text-[#D4C9BC]">
                      <tr>
                        <th className="px-4 py-3 font-bold">Order ID</th>
                        <th className="px-4 py-3 font-bold">Paket</th>
                        <th className="px-4 py-3 font-bold">Nominal (IDR)</th>
                        <th className="px-4 py-3 font-bold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0E6D6] dark:divide-[#342E28]">
                      {history.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-3 font-mono font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
                            {item.orderId}
                          </td>
                          <td className="px-4 py-3 text-[#4A4036] dark:text-[#D4C9BC]">
                            {item.plan === 'pro_yearly' ? 'Pro Tahunan' : 'Pro Bulanan'}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                            {formatMoney(item.grossAmount)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_LABELS[item.status].className}`}
                            >
                              {STATUS_LABELS[item.status].label}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
