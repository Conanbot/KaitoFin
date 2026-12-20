import React from 'react';
import type { Metadata } from 'next';
import { MessageCircle } from 'lucide-react';
import { PublicPageShell } from '@/components/PublicPageShell';
import {
  ADMIN_EMAIL_DEFAULT,
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
} from '@/lib/seed-data';

export const metadata: Metadata = {
  title: 'Kebijakan Pengembalian Dana (Refund Policy) — KaitoFin',
  description:
    'Ketentuan, syarat, batas waktu, dan prosedur pengajuan pengembalian dana untuk paket Pro KaitoFin dalam Rupiah (IDR).',
};

export default function RefundPolicyPage() {
  const waDisplay = formatWhatsappDisplay('6285179564114');
  return (
    <PublicPageShell>
      <article className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 sm:p-10 dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
            Kebijakan Pengembalian Dana (Refund Policy)
          </h1>
          <p className="mt-2 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Terakhir diperbarui: Desember 2026 · Berlaku untuk seluruh transaksi paket Pro KaitoFin (IDR)
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            1. Ketentuan Umum Pengajuan Refund
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Setiap pengajuan pengembalian dana diproses melalui pemeriksaan dan verifikasi oleh tim
            KaitoFin. Kami tidak menerapkan pengembalian dana otomatis tanpa verifikasi status
            transaksi dan bukti pembayaran.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            2. Kondisi yang Memenuhi Syarat Refund
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            <li>Terjadi pembayaran ganda (double charge) untuk pesanan dan periode yang sama.</li>
            <li>
              Saldo telah terpotong dan berstatus berhasil di sisi penyedia pembayaran, namun paket
              Pro tidak aktif dalam waktu lebih dari 2×24 jam setelah verifikasi gagal ditangani.
            </li>
            <li>
              Gangguan teknis berkepanjangan pada layanan inti paket Pro yang terkonfirmasi berasal
              dari sistem KaitoFin dan tidak dapat dipulihkan dalam waktu wajar.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            3. Kondisi yang Tidak Memenuhi Syarat Refund
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            <li>Perubahan pikiran setelah paket Pro aktif dan fitur telah digunakan.</li>
            <li>Pengajuan yang melewati batas waktu pengajuan yang ditentukan.</li>
            <li>Akun dibatasi karena pelanggaran Syarat & Ketentuan atau penyalahgunaan sistem.</li>
            <li>Ketidakcocokan akibat perangkat pengguna tidak terhubung ke internet atau browser kedaluwarsa.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            4. Batas Waktu Pengajuan
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Pengajuan refund wajib disampaikan paling lambat <strong>7 (tujuh) hari kalender</strong>{' '}
            sejak tanggal transaksi tercatat berhasil pada bukti pembayaran.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            5. Prosedur Pengajuan & Informasi yang Harus Disertakan
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Kirimkan permohonan melalui email{' '}
            <a
              href={`mailto:${ADMIN_EMAIL_DEFAULT}`}
              className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
            >
              {ADMIN_EMAIL_DEFAULT}
            </a>{' '}
            atau WhatsApp resmi <strong>{waDisplay}</strong> dengan menyertakan:
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            <li>Email akun Google yang terdaftar di KaitoFin.</li>
            <li>Order ID atau kode permintaan langganan.</li>
            <li>Tanggal, nominal pembayaran (Rupiah), dan bukti transaksi.</li>
            <li>Penjelasan singkat alasan pengajuan refund.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
            6. Estimasi Pemeriksaan & Metode Pengembalian Dana
          </h2>
          <p className="text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Pemeriksaan pengajuan dilakukan dalam estimasi <strong>3–7 hari kerja</strong> sejak
            informasi lengkap diterima. Apabila disetujui, pengembalian dana diproses melalui metode
            pembayaran asal atau transfer bank domestik (IDR) sesuai kebijakan penyedia pembayaran
            dan ketentuan hukum yang berlaku di Indonesia.
          </p>
        </section>

        <a
          href={buildAdminWhatsappUrl(
            '6285179564114',
            'Halo Admin KaitoFin, saya ingin menanyakan prosedur pengajuan pengembalian dana.'
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C]"
        >
          <MessageCircle className="h-4 w-4" />
          Hubungi Admin untuk Bantuan Refund
        </a>
      </article>
    </PublicPageShell>
  );
}
