import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Lock,
  MessageCircle,
  ScanLine,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { PublicPageShell } from '@/components/PublicPageShell';
import { getPublicPricingConfig } from '@/src/db/service.ts';
import { formatMoney } from '@/lib/finance';
import {
  ADMIN_EMAIL_DEFAULT,
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
} from '@/lib/seed-data';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'KaitoFin — Kelola Keuangan Pribadi & Bisnis Lebih Jernih',
  description:
    'Aplikasi pencatatan keuangan pribadi dan bisnis berbasis web di Indonesia. Catat transaksi, aset, investasi, AI scan struk, dan invoice usaha secara aman.',
  openGraph: {
    title: 'KaitoFin — Kelola Keuangan Pribadi & Bisnis Lebih Jernih',
    description:
      'Aplikasi pencatatan keuangan pribadi dan bisnis berbasis web di Indonesia. Transparan dalam Rupiah (IDR) dengan perlindungan privasi per akun.',
    type: 'website',
  },
};

const CAPABILITIES = [
  {
    number: '01',
    icon: Wallet,
    title: 'Pencatatan Transaksi & Transfer Konsisten',
    description:
      'Catat pemasukan, pengeluaran, investasi, dan transfer antar rekening secara akurat. Saldo setiap rekening selalu dihitung dari riwayat transaksi yang terverifikasi.',
    span: 'lg:col-span-7',
  },
  {
    number: '02',
    icon: ScanLine,
    title: 'AI Scan Struk & Ketik Bebas',
    description:
      'Gunakan foto struk atau kalimat sehari-hari untuk menyusun draft transaksi lebih cepat. AI hanya membuat draft—saldo tidak berubah sebelum Anda mengonfirmasi.',
    span: 'lg:col-span-5',
  },
  {
    number: '03',
    icon: TrendingUp,
    title: 'Rekening, Aset, Kategori & Investasi Pribadi',
    description:
      'Kelola dompet tunai, rekening bank, e-wallet, kewajiban, portofolio investasi manual, anggaran bulanan, dan kategori kustom yang terisolasi khusus untuk akun Anda.',
    span: 'lg:col-span-5',
  },
  {
    number: '04',
    icon: Briefcase,
    title: 'Workspace Bisnis Terpisah (Paket Pro)',
    description:
      'Pisahkan arus kas usaha dari keuangan pribadi. Catat modal pemilik, prive, katalog produk/jasa, daftar pelanggan, serta cetak invoice usaha dari satu tempat.',
    span: 'lg:col-span-7',
  },
];

const SECURITY_GUARANTEES = [
  {
    title: 'Wajib Login untuk Data Keuangan',
    body: 'Seluruh halaman transaksi, rekening, aset, investasi, dan bisnis dilindungi verifikasi sesi di server. Tidak ada data pengguna yang tampil di halaman publik.',
  },
  {
    title: 'Mulai Bersih Tanpa Data Contoh',
    body: 'Setiap akun baru dimulai dalam kondisi kosong tanpa saldo fiktif atau akun demo, sehingga catatan keuangan Anda sejak hari pertama sepenuhnya milik Anda.',
  },
  {
    title: 'Isolasi Data per Akun & Workspace',
    body: 'Setiap permintaan API memverifikasi identitas akun dan kepemilikan workspace secara ketat sebelum membaca atau mengubah catatan keuangan.',
  },
];

export default async function HomePage() {
  const pricing = await getPublicPricingConfig();
  const waDisplay = formatWhatsappDisplay(pricing.adminWhatsapp);
  const waHref = buildAdminWhatsappUrl(
    pricing.adminWhatsapp,
    'Halo Admin KaitoFin, saya ingin menanyakan informasi layanan atau aktivasi paket Pro KaitoFin.'
  );

  const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'KaitoFin',
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    inLanguage: 'id-ID',
    url: appUrl || undefined,
    description:
      'Aplikasi web pengelolaan keuangan pribadi dan bisnis dengan pencatatan transaksi, aset, kategori kustom, AI scan struk, dan invoice usaha.',
    offers: [
      {
        '@type': 'Offer',
        name: 'KaitoFin Free Personal',
        price: '0',
        priceCurrency: 'IDR',
      },
      {
        '@type': 'Offer',
        name: 'KaitoFin Pro Bulanan',
        price: String(pricing.planPrices.pro_monthly),
        priceCurrency: 'IDR',
      },
      {
        '@type': 'Offer',
        name: 'KaitoFin Pro Tahunan',
        price: String(pricing.planPrices.pro_yearly),
        priceCurrency: 'IDR',
      },
    ],
    publisher: {
      '@type': 'Organization',
      name: 'KaitoFin (Kaito Team)',
      email: ADMIN_EMAIL_DEFAULT,
    },
  };

  return (
    <PublicPageShell adminWhatsapp={pricing.adminWhatsapp}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="space-y-14 sm:space-y-16">
        <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-7 sm:p-10 lg:col-span-7 dark:border-[#3A322A] dark:bg-[#2A2520]">
            <div>
              <p className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                Personal &amp; Business Finance Management · Mata Uang Resmi IDR · Layanan Digital Indonesia
              </p>
              <h1 className="mt-4 font-display text-[clamp(2rem,3.8vw,3.25rem)] font-extrabold leading-[1.12] tracking-tight text-balance text-[#2A231D] dark:text-[#F5EFE6]">
                Catat arus kas pribadi dan bisnis dengan rapi, jernih, dan terverifikasi.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#4A4036] sm:text-base dark:text-[#D4C9BC]">
                KaitoFin membantu individu dan pemilik usaha mencatat pemasukan, pengeluaran,
                transfer rekening, aset, investasi, hingga invoice usaha dalam satu aplikasi web
                berbasis cloud yang terisolasi per akun.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/register"
                className="inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-xl bg-[#177373] px-6 text-sm font-bold text-white transition-colors hover:bg-[#125C5C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#177373] focus-visible:ring-offset-2"
              >
                <span>Mulai Sekarang</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-12 items-center whitespace-nowrap rounded-xl border border-[#DFD2BE] bg-white px-5 text-sm font-bold text-[#2A231D] transition-colors hover:border-[#177373] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6] dark:hover:border-[#5CD6D6]"
              >
                Login Akun
              </Link>
              <Link
                href="/pricing"
                className="text-sm font-bold text-[#146E6E] underline-offset-4 hover:underline dark:text-[#5CD6D6]"
              >
                Lihat Harga Paket
              </Link>
            </div>
          </div>

          <aside className="flex flex-col justify-between rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-7 sm:p-8 lg:col-span-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Ringkasan Layanan KaitoFin</span>
              </div>
              <h2 className="mt-3 font-display text-xl font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                Dirancang untuk kendali penuh atas catatan keuangan Anda
              </h2>
              <ul className="mt-5 space-y-3.5 text-sm text-[#4A4036] dark:text-[#D4C9BC]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#237A4B] dark:text-[#76E0A6]" />
                  <span>
                    <strong className="text-[#2A231D] dark:text-[#F5EFE6]">Paket Free Personal</strong>{' '}
                    — Rp0 selamanya untuk pencatatan transaksi, rekening, kategori, anggaran, dan laporan CSV.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
                  <span>
                    <strong className="text-[#2A231D] dark:text-[#F5EFE6]">Paket Pro Bisnis</strong> —
                    mulai{' '}
                    <span className="font-mono font-bold tabular-nums">
                      {formatMoney(pricing.planPrices.pro_monthly)}
                    </span>
                    /bulan untuk workspace bisnis, invoice, pelanggan, dan AI tanpa kuota harian.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
                  <span>
                    <strong className="text-[#2A231D] dark:text-[#F5EFE6]">Akses Privat Terverifikasi</strong>{' '}
                    — fitur dashboard, transaksi, aset, investasi, dan bisnis hanya dapat dibuka setelah login akun Google.
                  </span>
                </li>
              </ul>
            </div>

            <div className="mt-6 border-t border-[#EFE5D5] pt-5 text-xs text-[#5E5247] dark:border-[#342E28] dark:text-[#C7BCAE]">
              <p>
                Dukungan resmi: <strong className="text-[#2A231D] dark:text-[#F5EFE6]">{ADMIN_EMAIL_DEFAULT}</strong> ·
                WhatsApp <strong className="font-mono text-[#2A231D] dark:text-[#F5EFE6]">{waDisplay}</strong>
              </p>
            </div>
          </aside>
        </section>

        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                Kapabilitas Produk
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-balance text-[#2A231D] sm:text-3xl dark:text-[#F5EFE6]">
                Alat lengkap untuk pencatatan harian hingga pemisahan kas usaha
              </h2>
            </div>
            <Link
              href="/product"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
            >
              <span>Pelajari semua fitur</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <article
                  key={cap.number}
                  className={`${cap.span} rounded-3xl border border-[#E5D7C3] bg-[#FFFAF0] p-6 sm:p-7 dark:border-[#3A322A] dark:bg-[#2A2520]`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#146E6E] tabular-nums dark:text-[#5CD6D6]">
                      {cap.number}.
                    </span>
                    <Icon className="h-5 w-5 text-[#177373] dark:text-[#5CD6D6]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                    {cap.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                    {cap.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                Transparansi Harga · Mata Uang Rupiah (IDR)
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-balance text-[#2A231D] sm:text-3xl dark:text-[#F5EFE6]">
                Mulai gratis untuk pribadi, upgrade kapan saja saat bisnis berkembang
              </h2>
            </div>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
            >
              <span>Bandingkan paket lengkap</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-3xl border border-[#E5D7C3] bg-[#FFFAF0] p-6 dark:border-[#3A322A] dark:bg-[#2A2520]">
              <div>
                <p className="text-xs font-bold text-[#5E5247] dark:text-[#C7BCAE]">Free — Personal</p>
                <p className="mt-2 font-mono text-3xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                  {formatMoney(0)}
                </p>
                <p className="mt-1 text-xs text-[#5E5247] dark:text-[#C7BCAE]">
                  Gratis selamanya · Tanpa kartu kredit
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                  Transaksi harian, transfer rekening, aset, kewajiban, kategori kustom, anggaran,
                  laporan CSV, dan kuota AI harian (5 kali/hari).
                </p>
              </div>
              <Link
                href="/register"
                className="mt-6 flex h-11 items-center justify-center rounded-xl border border-[#DFD2BE] bg-white text-sm font-bold text-[#2A231D] transition-colors hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
              >
                Daftar Gratis
              </Link>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-[#177373]/40 bg-[#FFFAF0] p-6 dark:bg-[#2A2520]">
              <div>
                <p className="text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]">Pro Bulanan</p>
                <p className="mt-2 font-mono text-3xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                  {formatMoney(pricing.planPrices.pro_monthly)}
                  <span className="ml-1 font-sans text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                    / bulan
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#5E5247] dark:text-[#C7BCAE]">
                  Durasi 1 bulan · Mode Bisnis &amp; AI tanpa kuota harian
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                  Semua fitur Personal ditambah workspace bisnis terpisah, pencatatan pelanggan,
                  katalog produk/jasa, dan invoice siap cetak.
                </p>
              </div>
              <Link
                href="/pricing"
                className="mt-6 flex h-11 items-center justify-center rounded-xl bg-[#177373] text-sm font-bold text-white transition-colors hover:bg-[#125C5C]"
              >
                Detail Pro Bulanan
              </Link>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border-2 border-[#177373] bg-[#FFFAF0] p-6 dark:bg-[#2A2520]">
              <div>
                <p className="text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]">
                  Pro Tahunan · Hemat ± 2 Bulan
                </p>
                <p className="mt-2 font-mono text-3xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                  {formatMoney(pricing.planPrices.pro_yearly)}
                  <span className="ml-1 font-sans text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
                    / tahun
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#5E5247] dark:text-[#C7BCAE]">
                  Durasi 12 bulan · Prioritas dukungan WhatsApp
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                  Seluruh fitur paket Pro dengan biaya tahunan yang lebih hemat dan perpanjangan
                  menyambung sisa masa aktif.
                </p>
              </div>
              <Link
                href="/pricing"
                className="mt-6 flex h-11 items-center justify-center rounded-xl bg-[#177373] text-sm font-bold text-white transition-colors hover:bg-[#125C5C]"
              >
                Detail Pro Tahunan
              </Link>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-7 sm:p-10 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
              Privasi, Keamanan &amp; Transparansi Layanan
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
              Keamanan data keuangan Anda adalah prioritas utama
            </h2>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {SECURITY_GUARANTEES.map((item) => (
              <div key={item.title} className="space-y-1.5">
                <h3 className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#EFE5D5] pt-6 dark:border-[#342E28]">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold">
              <Link href="/terms" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
                Syarat &amp; Ketentuan
              </Link>
              <Link href="/refund-policy" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
                Kebijakan Pengembalian Dana
              </Link>
              <Link href="/privacy-policy" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
                Kebijakan Privasi
              </Link>
              <Link href="/contact" className="text-[#146E6E] hover:underline dark:text-[#5CD6D6]">
                Kontak Bisnis
              </Link>
            </div>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] transition-colors hover:border-[#177373] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
            >
              <MessageCircle className="h-4 w-4 text-[#177373] dark:text-[#5CD6D6]" aria-hidden="true" />
              <span>Hubungi Admin ({waDisplay})</span>
            </a>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
