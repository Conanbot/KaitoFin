'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertTriangle, CheckCircle2, Loader2, Lock, MessageCircle, ShieldCheck } from 'lucide-react';
import { auth, authFetch } from '@/src/lib/firebase';
import { formatMoney } from '@/lib/finance';
import { buildAdminWhatsappUrl } from '@/lib/seed-data';

declare global {
  interface Window {
    snap?: {
      embed: (
        snapToken: string,
        options: {
          embedId: string;
          onSuccess?: (result: { order_id?: string }) => void;
          onPending?: (result: { order_id?: string }) => void;
          onError?: () => void;
          onClose?: () => void;
        }
      ) => void;
    };
  }
}

function loadSnapScript(src: string, clientKey: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-midtrans-snap="true"]');
    if (existing) {
      const sameSrc = existing.getAttribute('src') === src;
      const sameKey = existing.getAttribute('data-client-key') === clientKey;
      if (sameSrc && sameKey) {
        if (window.snap) {
          resolve();
          return;
        }
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Gagal memuat Midtrans Snap JS.')), {
          once: true,
        });
        return;
      }
      existing.remove();
      delete window.snap;
    }
    const script = document.createElement('script');
    script.src = src;
    script.setAttribute('data-client-key', clientKey);
    script.setAttribute('data-midtrans-snap', 'true');
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Gagal memuat komponen pembayaran Midtrans.'));
    document.body.appendChild(script);
  });
}

export function CheckoutClient({
  planPrices,
  adminWhatsapp,
  midtransEnabled,
  midtransConfigured = false,
  midtransMode = 'sandbox',
}: {
  planPrices: { pro_monthly: number; pro_yearly: number };
  adminWhatsapp: string;
  midtransEnabled: boolean;
  midtransConfigured?: boolean;
  midtransMode?: 'sandbox' | 'production';
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPlan =
    searchParams.get('plan') === 'pro_yearly' ? 'pro_yearly' : 'pro_monthly';

  const [selectedPlan, setSelectedPlan] = useState<'pro_monthly' | 'pro_yearly'>(initialPlan);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [embedded, setEmbedded] = useState(false);
  const idempotencyRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const currentAmount =
    selectedPlan === 'pro_yearly' ? planPrices.pro_yearly : planPrices.pro_monthly;

  const startEmbeddedCheckout = async (forceNew = false) => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    setEmbedded(false);

    if (forceNew || !idempotencyRef.current) {
      idempotencyRef.current = `chk-${selectedPlan}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    try {
      const res = await authFetch(
        '/api/v1/payments/midtrans/snap',
        {
          method: 'POST',
          body: JSON.stringify({
            plan: selectedPlan,
            idempotencyKey: idempotencyRef.current,
            ...(forceNew ? { forceNew: true } : {}),
          }),
        },
        user
      );
      const json = (await res.json().catch(() => ({}))) as {
        data?: {
          orderId: string;
          snapToken: string;
          clientKey: string;
          snapJsUrl: string;
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.data?.snapToken) {
        setErrorMsg(json.error?.message || 'Gagal menyiapkan pembayaran Midtrans.');
        return;
      }

      const { orderId: createdOrderId, snapToken, clientKey, snapJsUrl } = json.data;
      setOrderId(createdOrderId);

      await loadSnapScript(snapJsUrl, clientKey);
      if (!window.snap?.embed) {
        setErrorMsg('Komponen Midtrans Snap tidak tersedia. Silakan muat ulang halaman.');
        return;
      }

      setEmbedded(true);
      // Defer embed slightly so container element is painted and cleared before embedding
      setTimeout(() => {
        const container = document.getElementById('midtrans-snap-container');
        if (container) {
          container.innerHTML = '';
        }
        window.snap?.embed(snapToken, {
          embedId: 'midtrans-snap-container',
          onSuccess: (result) => {
            const target = result?.order_id || createdOrderId;
            router.push(`/payment/status?order_id=${encodeURIComponent(target)}`);
          },
          onPending: (result) => {
            const target = result?.order_id || createdOrderId;
            router.push(`/payment/status?order_id=${encodeURIComponent(target)}`);
          },
          onError: () => {
            setErrorMsg('Terjadi kendala saat memproses pembayaran. Anda dapat memeriksa status di halaman Status Pembayaran.');
          },
          onClose: () => {
            // Keep user inside KaitoFin checkout page
          },
        });
      }, 60);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal terhubung ke layanan pembayaran.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 sm:p-8 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]">
          <ShieldCheck className="h-4 w-4" />
          <span>Pembayaran Aman di Website KaitoFin (IDR)</span>
          {midtransMode === 'sandbox' && (
            <span className="rounded-full bg-[#FFE9A8] px-2.5 py-0.5 text-[11px] font-bold text-[#5C4100] dark:bg-[#5E480F] dark:text-[#FFE9A8]">
              Mode Sandbox (Uji Coba)
            </span>
          )}
        </div>
        <h1 className="mt-2 font-display text-2xl font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
          Checkout Paket KaitoFin Pro
        </h1>
        <p className="mt-1 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
          Seluruh proses pembayaran menggunakan Midtrans Snap Embedded langsung di halaman ini tanpa
          pengalihan ke website pembayaran eksternal. Status paket Pro hanya aktif setelah
          verifikasi notifikasi resmi dari Midtrans di server.
        </p>

        {!midtransEnabled ? (
          <div className="mt-6 space-y-3 rounded-2xl border border-[#D4AF49] bg-[#FFF8E1] p-4 text-xs text-[#5A3F00] dark:border-[#6A541A] dark:bg-[#332A16] dark:text-[#FFE9A8]">
            <p className="font-bold">Pembayaran online Midtrans belum aktif</p>
            <p>
              {!midtransConfigured ? (
                <>
                  API key Midtrans belum terdeteksi di server. Pastikan environment variable{' '}
                  <code className="font-mono">MIDTRANS_SERVER_KEY</code> dan{' '}
                  <code className="font-mono">NEXT_PUBLIC_MIDTRANS_CLIENT_KEY</code> (atau{' '}
                  <code className="font-mono">MIDTRANS_CLIENT_KEY</code>) sudah dipasang pada server
                  dan aplikasi sudah di-restart/redeploy.
                </>
              ) : (
                <>
                  API key Midtrans sudah terdeteksi di server, namun toggle{' '}
                  <strong>Aktifkan Midtrans</strong> di <strong>Admin Panel → Pengaturan</strong>{' '}
                  sedang dinonaktifkan.
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center rounded-xl bg-[#177373] px-4 font-bold text-white"
              >
                Kembali ke Dashboard
              </Link>
              <a
                href={buildAdminWhatsappUrl(
                  adminWhatsapp,
                  `Halo Admin KaitoFin, saya ingin menanyakan aktivasi paket ${selectedPlan === 'pro_yearly' ? 'Pro Tahunan' : 'Pro Bulanan'}.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#5A3F00]/30 bg-white px-4 font-bold text-[#2A231D]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Hubungi Admin WA
              </a>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedPlan('pro_monthly');
                  idempotencyRef.current = null;
                }}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  selectedPlan === 'pro_monthly'
                    ? 'border-[#177373] bg-[#177373]/10 ring-1 ring-[#177373]'
                    : 'border-[#DFD2BE] bg-white dark:border-[#3E362E] dark:bg-[#1E1A16]'
                }`}
              >
                <p className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                  Pro Bulanan (1 Bulan)
                </p>
                <p className="mt-1 font-mono text-xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                  {formatMoney(planPrices.pro_monthly)}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedPlan('pro_yearly');
                  idempotencyRef.current = null;
                }}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  selectedPlan === 'pro_yearly'
                    ? 'border-[#177373] bg-[#177373]/10 ring-1 ring-[#177373]'
                    : 'border-[#DFD2BE] bg-white dark:border-[#3E362E] dark:bg-[#1E1A16]'
                }`}
              >
                <p className="text-xs font-semibold text-[#146E6E] dark:text-[#5CD6D6]">
                  Pro Tahunan (12 Bulan)
                </p>
                <p className="mt-1 font-mono text-xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                  {formatMoney(planPrices.pro_yearly)}
                </p>
              </button>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-[#EFE5D5] bg-white px-4 py-3 text-sm dark:border-[#3A322A] dark:bg-[#1E1A16]">
              <span className="font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                Total Tagihan (Rupiah)
              </span>
              <span className="font-mono text-lg font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                {formatMoney(currentAmount)}
              </span>
            </div>

            {!authReady ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                <Loader2 className="h-4 w-4 animate-spin text-[#177373]" />
                <span>Memeriksa sesi login...</span>
              </div>
            ) : !user ? (
              <div className="rounded-2xl border border-[#DFD2BE] bg-white p-4 text-center dark:border-[#3E362E] dark:bg-[#1E1A16]">
                <Lock className="mx-auto h-5 w-5 text-[#177373] dark:text-[#5CD6D6]" />
                <p className="mt-2 text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                  Login diperlukan sebelum membayar
                </p>
                <p className="mt-1 text-xs text-[#5E5247] dark:text-[#C7BCAE]">
                  Masuk agar paket Pro terhubung ke akun Google milikmu.
                </p>
                <Link
                  href="/login?next=/checkout"
                  className="mt-3 inline-flex h-10 items-center rounded-xl bg-[#177373] px-5 text-xs font-bold text-white hover:bg-[#125C5C]"
                >
                  Masuk dengan Google
                </Link>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => startEmbeddedCheckout(false)}
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#177373] text-sm font-bold text-white transition-colors hover:bg-[#125C5C] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Menyiapkan Pembayaran...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Bayar Sekarang (Midtrans Snap)
                      </>
                    )}
                  </button>
                  {orderId && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => startEmbeddedCheckout(true)}
                      className="flex h-12 items-center justify-center rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] transition-colors hover:bg-[#F3E9D8] disabled:cursor-not-allowed disabled:opacity-55 dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                    >
                      Buat Pesanan Baru
                    </button>
                  )}
                </div>

                {midtransMode === 'sandbox' && (
                  <div className="rounded-2xl border border-[#D4AF49]/60 bg-[#FFF8E1] p-3.5 text-[11px] leading-relaxed text-[#5A3F00] dark:border-[#6A541A] dark:bg-[#332A16] dark:text-[#FFE9A8]">
                    <p className="font-bold">Panduan Simulasi Sandbox Midtrans</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      <li>
                        <strong>Virtual Account (BCA/BNI/BRI/Permata)</strong>: salin nomor VA lalu
                        bayar di <strong>simulator.sandbox.midtrans.com → Virtual Account</strong>.
                      </li>
                      <li>
                        <strong>QRIS / GoPay</strong>: klik kanan gambar QR lalu pilih{' '}
                        <em>Copy image address</em> (bukan URL halaman), tempel ke simulator sebelum
                        15 menit. Jika QR gagal atau kedaluwarsa, klik <strong>Buat Pesanan Baru</strong>.
                      </li>
                      <li>
                        Setelah sukses di simulator, klik <strong>Cek Status Pembayaran</strong> untuk
                        sinkronisasi langsung & aktivasi paket Pro.
                      </li>
                    </ul>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#B43D36]/30 bg-[#B43D36]/10 p-3 text-xs font-semibold text-[#8C251F] dark:text-[#FFD1CE]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div
                  id="midtrans-snap-container"
                  className={`min-h-[20px] overflow-hidden rounded-2xl ${
                    embedded ? 'border border-[#DFD2BE] bg-white p-2 dark:border-[#3E362E]' : ''
                  }`}
                />

                {orderId && (
                  <p className="text-center text-xs text-[#5E5247] dark:text-[#C7BCAE]">
                    ID Pesanan: <span className="font-mono font-bold">{orderId}</span> ·{' '}
                    <Link
                      href={`/payment/status?order_id=${encodeURIComponent(orderId)}`}
                      className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]"
                    >
                      Cek Status Pembayaran
                    </Link>
                  </p>
                )}
                <p className="text-center text-xs">
                  <Link
                    href="/dashboard"
                    className="font-semibold text-[#5E5247] hover:underline dark:text-[#C7BCAE]"
                  >
                    ← Kembali ke Dashboard
                  </Link>
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
