'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Lock, ShieldCheck, Sparkles, Wallet, Waves, MessageCircle } from 'lucide-react';
import { useKaitoFin } from './KaitoFinProvider';
import {
  ADMIN_WHATSAPP_DEFAULT,
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
  normalizeWhatsappNumber,
} from '@/lib/seed-data';

export function LoginGate() {
  const { handleGoogleSignIn } = useKaitoFin();
  const [signingIn, setSigningIn] = useState(false);

  const adminWaNormalized = normalizeWhatsappNumber(ADMIN_WHATSAPP_DEFAULT);
  const adminWaDisplay = formatWhatsappDisplay(adminWaNormalized);
  const waHref = buildAdminWhatsappUrl(adminWaNormalized);

  const onLogin = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await handleGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF3E4] text-[#2A231D] dark:bg-[#1E1A16] dark:text-[#F5EFE6] flex flex-col justify-between px-4 py-6 sm:px-6 lg:py-10">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center">
        <div className="grid w-full items-center gap-8 lg:grid-cols-12">
          {/* Primary Sign-In Card (First on mobile for above-the-fold CTA) */}
          <div className="lg:col-span-6 lg:order-2">
            <div className="rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 sm:p-8 shadow-[0_12px_36px_rgba(42,35,29,0.08)] dark:border-[#3E362E] dark:bg-[#2A2520]">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1F8A8A] text-white shadow-sm">
                  <Waves className="h-6 w-6" />
                </span>
                <div>
                  <p className="font-display text-2xl font-extrabold tracking-tight text-[#2A231D] dark:text-[#F5EFE6]">
                    KaitoFin
                  </p>
                  <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                    Your Money, Clearly Managed
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight text-[#2A231D] dark:text-[#F5EFE6]">
                  Masuk untuk mengelola keuanganmu
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                  Akun baru dimulai bersih tanpa data contoh. Semua rekening, kategori, aset, dan transaksi tersimpan aman dan terpisah khusus untuk akun Google milikmu.
                </p>
              </div>

              <button
                type="button"
                data-testid="google-login-button"
                disabled={signingIn}
                onClick={onLogin}
                className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl bg-[#177373] px-5 py-3.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#125C5C] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Lock className="h-4 w-4 shrink-0" />
                <span>{signingIn ? 'Menghubungkan ke Google...' : 'Masuk dengan Akun Google'}</span>
              </button>

              <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#F3E9D8] px-3.5 py-2.5 text-xs font-medium text-[#4A4036] dark:bg-[#1E1A16] dark:text-[#D4C9BC]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#1F8A8A] dark:text-[#4FC3C3]" />
                <span>Wajib login — akses data dilindungi verifikasi sesi per pengguna.</span>
              </div>

              <div className="mt-5 border-t border-[#E6D9C5] pt-4 dark:border-[#3E362E]">
                <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                  Butuh bantuan atau aktivasi paket Pro? Hubungi Admin WhatsApp:
                </p>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{adminWaDisplay}</span>
                </a>
              </div>
            </div>
          </div>

          {/* Value Proposition Column */}
          <div className="space-y-4 lg:col-span-6 lg:order-1">
            <div className="rounded-3xl border border-[#E6D9C5] bg-[#FFFAF0]/85 p-5 dark:border-[#3A322A] dark:bg-[#2A2520]/85">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#CDEEDD] text-[#1A6B4A] dark:bg-[#1E4735] dark:text-[#7CE0B5]">
                  <Wallet className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                    Rekening, Aset & Kategori Fleksibel
                  </h2>
                  <p className="mt-1 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
                    Tambah, ubah, dan hapus rekening, aset lainnya, investasi, kewajiban, serta kategori sesuai kebutuhan pribadi maupun usahamu.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-[#E6D9C5] bg-[#FFFAF0]/85 p-5 dark:border-[#3A322A] dark:bg-[#2A2520]/85">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C7EAF0] text-[#146E6E] dark:bg-[#1B4249] dark:text-[#7CE0E0]">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                    Catat Manual, Scan Struk & Ketik Bebas
                  </h2>
                  <p className="mt-1 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
                    AI hanya membantu membuat draft. Saldo hanya berubah setelah kamu mengonfirmasi, dan input manual selalu siap dipakai kapan saja.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="mt-6 space-y-2 text-center text-xs font-medium text-[#5E5247] dark:text-[#B8ACA0]">
        <nav
          aria-label="Informasi publik KaitoFin"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5"
        >
          <Link href="/product" className="font-semibold text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Produk & Layanan
          </Link>
          <Link href="/pricing" className="font-semibold text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Harga
          </Link>
          <Link href="/terms" className="font-semibold text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Syarat & Ketentuan
          </Link>
          <Link href="/refund-policy" className="font-semibold text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Refund Policy
          </Link>
          <Link href="/privacy-policy" className="font-semibold text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Kebijakan Privasi
          </Link>
          <Link href="/contact" className="font-semibold text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
            Kontak
          </Link>
        </nav>
        <p>KaitoFin · Pencatatan Keuangan Personal & Bisnis · Admin WA {adminWaDisplay}</p>
      </footer>
    </div>
  );
}
