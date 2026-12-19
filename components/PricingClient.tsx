'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, CreditCard, Info, MessageCircle } from 'lucide-react';
import { formatMoney } from '@/lib/finance';
import { buildAdminWhatsappUrl, formatWhatsappDisplay } from '@/lib/seed-data';

export function PricingClient({
  planPrices,
  adminWhatsapp,
  midtransEnabled,
}: {
  planPrices: { pro_monthly: number; pro_yearly: number };
  adminWhatsapp: string;
  midtransEnabled: boolean;
}) {
  const waDisplay = formatWhatsappDisplay(adminWhatsapp);

  return (
    <div className="space-y-8">
      <div className="text-center">
        <span className="inline-flex rounded-full bg-[#C7EAF0] px-3 py-1 text-xs font-bold text-[#115959] dark:bg-[#1B4249] dark:text-[#8BE8E8]">
          Harga Resmi dalam Rupiah (IDR)
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-[#2A231D] sm:text-4xl dark:text-[#F5EFE6]">
          Pilih Paket KaitoFin Sesuai Kebutuhan
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-[#4A4036] dark:text-[#D4C9BC]">
          Semua transaksi komersial menggunakan mata uang Rupiah (Rp). Harga dikonfigurasi dari
          server dan dapat diperbarui pemilik layanan sesuai kebijakan yang diumumkan.
        </p>
      </div>

      {!midtransEnabled && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#D4AF49] bg-[#FFF8E1] p-4 text-xs text-[#5A3F00] dark:border-[#6A541A] dark:bg-[#332A16] dark:text-[#FFE9A8]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-relaxed">
            Pembayaran otomatis Midtrans saat ini belum diaktifkan untuk produksi (sedang dalam
            tahap persiapan & verifikasi). Untuk pertanyaan atau permintaan aktivasi paket Pro,
            silakan hubungi Admin WhatsApp resmi di <strong>{waDisplay}</strong>.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {/* Free Plan */}
        <div className="flex flex-col justify-between rounded-3xl border border-[#E5D7C3] bg-[#FFFAF0] p-6 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#5E5247] dark:text-[#C7BCAE]">
              Free — Personal
            </p>
            <p className="mt-2 font-mono text-3xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
              {formatMoney(0)}
            </p>
            <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Gratis selamanya untuk keuangan pribadi
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
              {[
                'Pencatatan pemasukan, pengeluaran & investasi',
                'Transfer antar rekening otomatis & konsisten',
                'Dashboard pribadi, laporan & export CSV',
                'Pengelolaan aset, rekening & kewajiban',
                'Kategori pribadi yang dapat dikustomisasi',
                'Input manual tanpa batas wajar',
                'Kuota AI harian sesuai kebijakan (5 kali/hari)',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <Link
            href="/"
            className="mt-6 flex h-11 items-center justify-center rounded-xl border border-[#DFD2BE] bg-white text-sm font-bold text-[#2A231D] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
          >
            Mulai Gratis
          </Link>
        </div>

        {/* Pro Monthly */}
        <div className="flex flex-col justify-between rounded-3xl border border-[#177373]/40 bg-[#FFFAF0] p-6 dark:bg-[#2A2520]">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#146E6E] dark:text-[#5CD6D6]">
              Pro Bulanan
            </p>
            <p className="mt-2 font-mono text-3xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
              {formatMoney(planPrices.pro_monthly)}
              <span className="ml-1 font-sans text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                / bulan
              </span>
            </p>
            <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Durasi langganan: 1 bulan sejak aktif
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
              {[
                'Seluruh fitur paket Free Personal',
                'Workspace keuangan bisnis terpisah',
                'Transaksi bisnis (termasuk setor modal & prive)',
                'Manajemen pelanggan & katalog produk/jasa',
                'Pembuatan invoice siap cetak & status lunas',
                'AI scan struk & ketik bebas tanpa kuota harian',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          {midtransEnabled ? (
            <Link
              href="/checkout?plan=pro_monthly"
              className="mt-6 flex h-11 items-center justify-center gap-2 rounded-xl bg-[#177373] text-sm font-bold text-white hover:bg-[#125C5C]"
            >
              <CreditCard className="h-4 w-4" />
              Berlangganan Bulanan
            </Link>
          ) : (
            <a
              href={buildAdminWhatsappUrl(
                adminWhatsapp,
                'Halo Admin KaitoFin, saya tertarik berlangganan paket Pro Bulanan.'
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 flex h-11 items-center justify-center gap-2 rounded-xl bg-[#177373] text-sm font-bold text-white hover:bg-[#125C5C]"
            >
              <MessageCircle className="h-4 w-4" />
              Hubungi Admin
            </a>
          )}
        </div>

        {/* Pro Yearly */}
        <div className="flex flex-col justify-between rounded-3xl border-2 border-[#177373] bg-[#FFFAF0] p-6 shadow-md dark:bg-[#2A2520]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#146E6E] dark:text-[#5CD6D6]">
                Pro Tahunan
              </p>
              <span className="rounded-full bg-[#CDEEDD] px-2.5 py-0.5 text-[11px] font-bold text-[#14593C] dark:bg-[#1E4735] dark:text-[#7CE0B5]">
                Hemat ± 2 Bulan
              </span>
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
              {formatMoney(planPrices.pro_yearly)}
              <span className="ml-1 font-sans text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                / tahun
              </span>
            </p>
            <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Durasi langganan: 12 bulan sejak aktif
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
              {[
                'Seluruh fitur paket Pro Bulanan',
                'Akses penuh selama 12 bulan',
                'Perpanjangan otomatis menyambung sisa masa aktif',
                'Data bisnis & pribadi tetap terisolasi penuh',
                'Prioritas dukungan admin via WhatsApp',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          {midtransEnabled ? (
            <Link
              href="/checkout?plan=pro_yearly"
              className="mt-6 flex h-11 items-center justify-center gap-2 rounded-xl bg-[#177373] text-sm font-bold text-white hover:bg-[#125C5C]"
            >
              <CreditCard className="h-4 w-4" />
              Berlangganan Tahunan
            </Link>
          ) : (
            <a
              href={buildAdminWhatsappUrl(
                adminWhatsapp,
                'Halo Admin KaitoFin, saya tertarik berlangganan paket Pro Tahunan.'
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 flex h-11 items-center justify-center gap-2 rounded-xl bg-[#177373] text-sm font-bold text-white hover:bg-[#125C5C]"
            >
              <MessageCircle className="h-4 w-4" />
              Hubungi Admin
            </a>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-[#E5D7C3] bg-[#FFFAF0] p-5 text-xs leading-relaxed text-[#4A4036] dark:border-[#3A322A] dark:bg-[#2A2520] dark:text-[#D4C9BC]">
        <p className="font-bold text-[#2A231D] dark:text-[#F5EFE6]">Informasi Pembayaran & Kebijakan</p>
        <p className="mt-1">
          Pembayaran online (saat diaktifkan) diproses langsung di dalam website KaitoFin melalui
          Midtrans Snap Embedded — tanpa mengalihkan pengguna ke halaman pembayaran eksternal.
          Pelajari lebih lanjut di{' '}
          <Link href="/terms" className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]">
            Syarat & Ketentuan
          </Link>
          ,{' '}
          <Link href="/refund-policy" className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]">
            Kebijakan Pengembalian Dana
          </Link>
          , dan{' '}
          <Link href="/privacy-policy" className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]">
            Kebijakan Privasi
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
