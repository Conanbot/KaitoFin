'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { AlertTriangle, CheckCircle2, Loader2, Lock, MessageCircle, ShieldCheck } from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  syncServerSessionCookie,
} from '@/src/lib/firebase';
import { sanitizeRedirectPath } from '@/src/lib/route-access';
import {
  ADMIN_WHATSAPP_DEFAULT,
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
} from '@/lib/seed-data';

export function AuthPageClient({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeRedirectPath(searchParams.get('next'), '/dashboard');

  const [checkingSession, setCheckingSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const waDisplay = formatWhatsappDisplay(ADMIN_WHATSAPP_DEFAULT);
  const waHref = buildAdminWhatsappUrl(ADMIN_WHATSAPP_DEFAULT);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (user) {
        try {
          const synced = await syncServerSessionCookie(user);
          if (active && synced) {
            router.replace(nextPath);
            router.refresh();
            return;
          }
        } catch {
          // Stay on auth page if session sync fails
        }
      }
      if (active) {
        setCheckingSession(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [nextPath, router]);

  const handleGoogleAuth = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithGoogle();
      const synced = await syncServerSessionCookie(cred.user);
      if (!synced) {
        setErrorMsg('Gagal memverifikasi sesi di server. Silakan coba lagi.');
        setSubmitting(false);
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Jendela login Google ditutup sebelum selesai. Silakan coba kembali.');
      } else {
        setErrorMsg('Autentikasi Google gagal atau dibatalkan. Silakan coba lagi.');
      }
      setSubmitting(false);
    }
  };

  const isRegister = mode === 'register';

  return (
    <div className="mx-auto max-w-4xl">
      <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <section className="rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-7 sm:p-9 lg:col-span-7 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <p className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
            {isRegister ? 'Pendaftaran Akun Baru · Gratis Selamanya' : 'Akses Dashboard Privat'}
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#2A231D] sm:text-3xl dark:text-[#F5EFE6]">
            {isRegister ? 'Buat akun KaitoFin Anda' : 'Masuk ke akun KaitoFin Anda'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            {isRegister
              ? 'Daftar cepat menggunakan akun Google Anda. Akun baru dimulai dalam kondisi kosong tanpa data contoh agar catatan keuangan Anda sepenuhnya privat.'
              : 'Masuk dengan akun Google terdaftar untuk membuka dashboard, riwayat transaksi, aset, kategori, investasi, dan workspace bisnis Anda.'}
          </p>

          {checkingSession ? (
            <div className="mt-7 flex items-center gap-2 rounded-2xl border border-[#EFE5D5] bg-white px-4 py-3.5 text-sm font-semibold text-[#5E5247] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#C7BCAE]">
              <Loader2 className="h-4 w-4 animate-spin text-[#177373]" />
              <span>Memeriksa status sesi Anda...</span>
            </div>
          ) : (
            <div className="mt-7 space-y-4">
              <button
                type="button"
                data-testid={isRegister ? 'google-register-button' : 'google-login-button'}
                disabled={submitting}
                onClick={handleGoogleAuth}
                className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl bg-[#177373] px-5 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#125C5C] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#177373] focus-visible:ring-offset-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Memverifikasi sesi Google...</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 shrink-0" />
                    <span>
                      {isRegister ? 'Daftar dengan Akun Google' : 'Masuk dengan Akun Google'}
                    </span>
                  </>
                )}
              </button>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#B43D36]/30 bg-[#B43D36]/10 p-3 text-xs font-semibold text-[#8C251F] dark:text-[#FFD1CE]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <p className="text-xs leading-relaxed text-[#5E5247] dark:text-[#C7BCAE]">
                Dengan melanjutkan, Anda menyetujui{' '}
                <Link href="/terms" className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]">
                  Syarat &amp; Ketentuan
                </Link>{' '}
                dan{' '}
                <Link
                  href="/privacy-policy"
                  className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]"
                >
                  Kebijakan Privasi
                </Link>{' '}
                KaitoFin.
              </p>

              <div className="border-t border-[#EFE5D5] pt-4 text-sm text-[#4A4036] dark:border-[#342E28] dark:text-[#D4C9BC]">
                {isRegister ? (
                  <>
                    Sudah punya akun KaitoFin?{' '}
                    <Link
                      href={nextPath !== '/dashboard' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}
                      className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
                    >
                      Masuk di sini
                    </Link>
                  </>
                ) : (
                  <>
                    Belum punya akun?{' '}
                    <Link
                      href={nextPath !== '/dashboard' ? `/register?next=${encodeURIComponent(nextPath)}` : '/register'}
                      className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
                    >
                      Daftar gratis sekarang
                    </Link>
                  </>
                )}
              </div>
            </div>
          )}
        </section>

        <aside className="flex flex-col justify-between rounded-3xl border border-[#E5D7C3] bg-[#FFFAF0] p-7 lg:col-span-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Perlindungan Sesi &amp; Data</span>
            </div>
            <h2 className="font-display text-lg font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Data keuangan Anda terlindungi di server
            </h2>
            <ul className="space-y-3 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                <span>Autentikasi Google terverifikasi melalui Firebase Authentication &amp; cookie sesi server.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                <span>Data disimpan aman di database PostgreSQL Cloud SQL yang terisolasi per pengguna.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                <span>Setelah masuk, Anda langsung diarahkan ke Dashboard Keuangan Anda.</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 border-t border-[#EFE5D5] pt-4 text-xs text-[#5E5247] dark:border-[#342E28] dark:text-[#C7BCAE]">
            <p>Butuh bantuan akses atau aktivasi paket Pro?</p>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1.5 font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp Admin ({waDisplay})</span>
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
