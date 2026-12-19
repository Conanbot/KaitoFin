import React from 'react';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import { PublicPageShell } from '@/components/PublicPageShell';
import {
  ADMIN_EMAIL_DEFAULT,
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
} from '@/lib/seed-data';

const SECTIONS = [
  {
    title: '1. Identitas Layanan KaitoFin',
    body: 'KaitoFin adalah layanan aplikasi web pengelolaan keuangan pribadi dan usaha kecil (Personal Finance Management) yang membantu pengguna mencatat pemasukan, pengeluaran, investasi, transfer antar rekening, dan memantau kondisi keuangan secara terintegrasi.',
  },
  {
    title: '2. Definisi Layanan',
    body: 'Layanan mencakup dashboard pribadi, pencatatan manual, manajemen aset/rekening, manajemen kategori kustom, anggaran, jadwal rutin, kewajiban, investasi manual, laporan CSV, fitur AI berbantuan (scan struk dan input bahasa alami), serta fitur bisnis pada paket Pro.',
  },
  {
    title: '3. Ketentuan Pembuatan Akun',
    body: 'Pengguna wajib masuk menggunakan akun Google yang sah dan aktif untuk mengakses dashboard serta menyimpan data keuangan. Akun baru dimulai dalam kondisi kosong tanpa data contoh atau saldo otomatis.',
  },
  {
    title: '4. Tanggung Jawab Pengguna',
    body: 'Pengguna bertanggung jawab penuh atas keakuratan data keuangan yang dicatat, keamanan perangkat serta akun Google yang digunakan, dan kepatuhan penggunaan aplikasi sesuai peraturan yang berlaku di Indonesia.',
  },
  {
    title: '5. Penggunaan Fitur AI',
    body: 'Fitur scan struk dan ketik bebas menggunakan layanan Gemini AI untuk membantu menyusun draft transaksi. Keluaran AI bukan keputusan final: pengguna wajib memeriksa dan mengonfirmasi sebelum data disimpan ke buku kas.',
  },
  {
    title: '6. Ketentuan Paket Free dan Pro',
    body: 'Paket Free ditujukan untuk pencatatan keuangan pribadi dengan kuota fitur AI harian yang diatur oleh sistem. Paket Pro membuka workspace bisnis terpisah dan peningkatan batas penggunaan AI sesuai kebijakan wajar.',
  },
  {
    title: '7. Ketentuan Pembayaran',
    body: 'Seluruh harga paket komersial ditetapkan dalam mata uang Rupiah (IDR / Rp). Pembayaran online (ketika diaktifkan melalui Midtrans Snap Embedded) hanya dianggap sah dan mengaktifkan paket Pro setelah sistem backend menerima notifikasi terverifikasi dari Midtrans.',
  },
  {
    title: '8. Pembatalan Langganan',
    body: 'Pengguna dapat berhenti memperpanjang paket Pro kapan saja sebelum periode berakhir. Setelah masa aktif habis, akses fitur bisnis berubah menjadi terbatas/baca-saja tanpa menghapus data yang sudah tercatat, dan fitur keuangan pribadi tetap berjalan normal.',
  },
  {
    title: '9. Batasan Tanggung Jawab',
    body: 'KaitoFin bukan software akuntansi berstandar audit, bukan konsultan pajak, dan bukan penasihat keuangan resmi. Kami berupaya menjaga keakuratan perhitungan dan ketersediaan sistem, namun tidak bertanggung jawab atas kerugian keputusan finansial yang diambil berdasarkan laporan pribadi pengguna.',
  },
  {
    title: '10. Keamanan Akun',
    body: 'Setiap data keuangan terisolasi berdasarkan identitas akun pengguna di server. Akses ke panel administrasi dibatasi strictly kepada administrator utama yang terverifikasi. Pengguna dilarang mencoba mengakses data milik pengguna lain.',
  },
  {
    title: '11. Perubahan Ketentuan',
    body: 'Syarat dan Ketentuan ini dapat diperbarui dari waktu ke waktu untuk menyesuaikan fitur baru, kebijakan keamanan, atau ketentuan hukum dan mitra pembayaran. Perubahan akan ditampilkan pada halaman ini.',
  },
];

export default function TermsPage() {
  const waDisplay = formatWhatsappDisplay('6285179564114');
  return (
    <PublicPageShell>
      <article className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 sm:p-10 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
            Syarat & Ketentuan KaitoFin
          </h1>
          <p className="mt-2 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Terakhir diperbarui: Desember 2026
          </p>
        </div>

        <div className="space-y-5">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">{s.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
                {s.body}
              </p>
            </section>
          ))}

          <section>
            <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              12. Kontak Resmi
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
              Untuk pertanyaan terkait Syarat & Ketentuan, bantuan teknis, atau konfirmasi layanan:
            </p>
            <ul className="mt-2 space-y-1 text-sm font-medium text-[#2A231D] dark:text-[#F5EFE6]">
              <li>
                Email:{' '}
                <a
                  href={`mailto:${ADMIN_EMAIL_DEFAULT}`}
                  className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
                >
                  {ADMIN_EMAIL_DEFAULT}
                </a>
              </li>
              <li>
                WhatsApp: <span className="font-bold">{waDisplay}</span>
              </li>
            </ul>
            <a
              href={buildAdminWhatsappUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C]"
            >
              <MessageCircle className="h-4 w-4" />
              Hubungi Admin via WhatsApp
            </a>
          </section>
        </div>

        <div className="rounded-2xl border border-dashed border-[#C7B398] bg-[#FBF3E4]/70 p-4 text-xs text-[#4A4036] dark:border-[#52463A] dark:bg-[#1E1A16] dark:text-[#D4C9BC]">
          <p className="font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            [Perlu Dilengkapi Pemilik Sebelum Pengajuan Midtrans]
          </p>
          <p className="mt-1">
            Nama lengkap badan usaha / pemilik legal, nomor induk berusaha (jika ada), dan alamat
            korespondensi resmi belum dicantumkan di halaman ini.
          </p>
        </div>

        <p className="text-xs text-[#5E5247] dark:text-[#C7BCAE]">
          Lihat juga{' '}
          <Link href="/refund-policy" className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]">
            Kebijakan Pengembalian Dana
          </Link>{' '}
          dan{' '}
          <Link href="/privacy-policy" className="font-bold text-[#146E6E] underline dark:text-[#5CD6D6]">
            Kebijakan Privasi
          </Link>
          .
        </p>
      </article>
    </PublicPageShell>
  );
}
