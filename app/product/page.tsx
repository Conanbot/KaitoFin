import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BarChart3,
  Briefcase,
  CheckCircle2,
  ScanLine,
  ShieldCheck,
  Tag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { PublicPageShell } from '@/components/PublicPageShell';

export const metadata: Metadata = {
  title: 'Produk & Layanan — KaitoFin',
  description:
    'Pelajari fitur lengkap KaitoFin: pencatatan transaksi manual & transfer, AI scan struk, manajemen aset & kategori pribadi, investasi, dan mode bisnis.',
};

const FEATURES = [
  {
    icon: Wallet,
    title: 'Pencatatan Keuangan Manual & Transfer',
    desc: 'Catat pemasukan, pengeluaran, investasi, dan transfer antar rekening dengan perhitungan saldo otomatis dari riwayat ledger.',
    bg: 'bg-[#C7EAF0]',
  },
  {
    icon: ScanLine,
    title: 'Pencatatan Otomatis Berbantuan AI',
    desc: 'Scan foto struk belanja dan input bahasa alami menggunakan Gemini AI. AI hanya membuat draft dan selalu membutuhkan konfirmasi pengguna.',
    bg: 'bg-[#CDEEDD]',
  },
  {
    icon: BarChart3,
    title: 'Dashboard & Rekap Keuangan',
    desc: 'Pantau ringkasan pemasukan, pengeluaran, selisih bersih, distribusi kategori, tren bulanan, dan export laporan CSV.',
    bg: 'bg-[#FFE9A8]',
  },
  {
    icon: Tag,
    title: 'Pengelolaan Aset, Rekening & Kategori Pribadi',
    desc: 'Tambah, ubah, arsipkan, dan hapus rekening/aset serta buat kategori kustom (Pengeluaran, Pemasukan, Investasi) khusus untuk akun Anda.',
    bg: 'bg-[#FFD9B8]',
  },
  {
    icon: TrendingUp,
    title: 'Investasi, Anggaran & Target',
    desc: 'Pantau nilai portofolio investasi manual, kewajiban/cicilan, anggaran bulanan dengan peringatan 80%/100%, jadwal rutin, reimburse, dan target tabungan.',
    bg: 'bg-[#F8D3DE]',
  },
  {
    icon: Briefcase,
    title: 'Mode Bisnis (Paket Pro)',
    desc: 'Workspace usaha terpisah dari keuangan pribadi untuk mencatat transaksi bisnis (termasuk setor modal & prive), pelanggan, produk/jasa, serta invoice siap cetak.',
    bg: 'bg-[#C7EAF0]',
  },
];

export default function ProductPage() {
  return (
    <PublicPageShell>
      <div className="space-y-10">
        <section className="rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 sm:p-10 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C7EAF0] px-3 py-1 text-xs font-bold text-[#115959] dark:bg-[#1B4249] dark:text-[#8BE8E8]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Produk & Layanan Resmi
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold leading-tight text-[#2A231D] sm:text-4xl dark:text-[#F5EFE6]">
            KaitoFin — Personal Finance Management
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4A4036] sm:text-base dark:text-[#D4C9BC]">
            KaitoFin adalah aplikasi pencatatan dan pengelolaan keuangan yang membantu pengguna
            mencatat pemasukan, pengeluaran, investasi, dan memantau kondisi keuangan melalui
            dashboard terintegrasi.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/pricing"
              className="inline-flex h-11 items-center rounded-xl bg-[#177373] px-5 text-sm font-bold text-white hover:bg-[#125C5C]"
            >
              Lihat Harga Paket (IDR)
            </Link>
            <Link
              href="/register"
              className="inline-flex h-11 items-center rounded-xl border border-[#DFD2BE] bg-white px-5 text-sm font-bold text-[#2A231D] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
            >
              Mulai Sekarang
            </Link>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            Fitur yang Tersedia Saat Ini
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <article
                  key={f.title}
                  className="rounded-2xl border border-[#E5D7C3] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]"
                >
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl text-[#2A231D] ${f.bg}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-3 text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                    {f.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                    {f.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="rounded-3xl border border-[#E5D7C3] bg-[#FFFAF0] p-6 sm:p-8 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <h2 className="font-display text-2xl font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            Perbedaan Paket Free & Pro
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[#E5D7C3] bg-white p-5 dark:border-[#3E362E] dark:bg-[#1E1A16]">
              <h3 className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                Free — Personal
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                  <span>Pencatatan pemasukan, pengeluaran, investasi, dan transfer</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                  <span>Dashboard keuangan pribadi, laporan & export CSV</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                  <span>Pengelolaan aset, rekening, kewajiban, anggaran, dan kategori pribadi</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                  <span>Kuota AI scan struk & ketik bebas harian (default 5 kali/hari)</span>
                </li>
              </ul>
            </div>
            <div className="rounded-2xl border-2 border-[#177373] bg-white p-5 dark:bg-[#1E1A16]">
              <h3 className="font-display text-lg font-extrabold text-[#146E6E] dark:text-[#5CD6D6]">
                Pro — Business
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
                  <span>Semua fitur paket Free Personal</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
                  <span>Workspace Bisnis terpisah dari keuangan pribadi</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
                  <span>Pelanggan, produk/jasa, invoice siap cetak & pencatatan pelunasan</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
                  <span>Pemakaian AI tanpa batas kuota harian (rate limit teknis tetap berlaku)</span>
                </li>
              </ul>
            </div>
          </div>
          <p className="mt-4 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Ketentuan penggunaan: KaitoFin membantu pencatatan operasional harian dan tidak
            menggantikan software akuntansi/pajak resmi atau nasihat keuangan profesional.
          </p>
        </section>
      </div>
    </PublicPageShell>
  );
}
