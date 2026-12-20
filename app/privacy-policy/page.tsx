import React from 'react';
import type { Metadata } from 'next';
import { PublicPageShell } from '@/components/PublicPageShell';
import { ADMIN_EMAIL_DEFAULT, formatWhatsappDisplay } from '@/lib/seed-data';

export const metadata: Metadata = {
  title: 'Kebijakan Privasi — KaitoFin',
  description:
    'Pelajari bagaimana KaitoFin mengumpulkan, mengisolasi, memproses, dan melindungi data akun serta catatan keuangan pengguna.',
};

export default function PrivacyPolicyPage() {
  const waDisplay = formatWhatsappDisplay('6285179564114');
  return (
    <PublicPageShell>
      <article className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 sm:p-10 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
            Kebijakan Privasi KaitoFin
          </h1>
          <p className="mt-2 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Terakhir diperbarui: Desember 2026
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            1. Data yang Dikumpulkan
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            <li>Informasi identitas akun Google (UID, alamat email, nama tampilan) melalui Firebase Authentication.</li>
            <li>Data keuangan yang Anda catat: rekening/aset, kategori, transaksi, anggaran, jadwal rutin, kewajiban, investasi, target tabungan, serta data bisnis jika menggunakan paket Pro.</li>
            <li>Metadata langganan, permintaan upgrade, serta riwayat pembayaran (Order ID, paket, nominal IDR, status pembayaran dari Midtrans).</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            2. Tujuan Pemrosesan Data
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Data diproses untuk menampilkan dashboard, menghitung saldo rekening dan laporan keuangan,
            memvalidasi kepemilikan data antar pengguna, mengelola kuota AI, serta memverifikasi
            status langganan paket Pro.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            3. Data Transaksi Keuangan & Isolasi
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Seluruh data transaksi keuangan disimpan terpisah berdasarkan identitas akun dan workspace
            pengguna di database PostgreSQL. Panel administrasi tidak menampilkan isi transaksi,
            saldo, maupun foto struk pengguna.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            4. Data Hasil Scan Struk & Penggunaan Gemini AI
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Saat Anda menggunakan fitur Scan Struk atau Ketik Bebas, gambar struk (yang telah
            dikompresi di perangkat Anda untuk menghapus metadata EXIF) atau teks transaksi beserta
            daftar nama kategori/rekening dikirim melalui server backend KaitoFin ke API Gemini AI
            (Google) untuk ekstraksi draft transaksi. Hasil ekstraksi tidak otomatis disimpan ke
            buku kas sebelum Anda mengonfirmasi. Ketentuan pemrosesan data oleh Google mengikuti
            kebijakan resmi Gemini API yang berlaku pada tier kunci API yang digunakan.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            5. Penyimpanan & Keamanan Data
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Akses API privat dilindungi verifikasi token autentikasi di server (`Firebase Admin SDK`)
            dan validasi kepemilikan workspace. Kunci rahasia server (database, Gemini AI, dan
            Midtrans Server Key) hanya disimpan di environment server dan tidak diekspos ke browser.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            6. Hak Pengguna & Penghapusan Akun
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Anda berhak melihat, mengekspor (CSV), mengedit, atau menghapus transaksi, rekening, dan
            kategori milik Anda. Untuk permintaan penghapusan akun beserta seluruh data terkait
            secara permanen, silakan kirim permintaan melalui email atau WhatsApp resmi kami agar
            dapat diverifikasi dan diproses oleh admin.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            7. Kontak Privasi
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Email:{' '}
            <a
              href={`mailto:${ADMIN_EMAIL_DEFAULT}`}
              className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
            >
              {ADMIN_EMAIL_DEFAULT}
            </a>{' '}
            · WhatsApp: <strong>{waDisplay}</strong>
          </p>
        </section>
      </article>
    </PublicPageShell>
  );
}
