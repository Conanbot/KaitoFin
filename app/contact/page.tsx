import React from 'react';
import { Clock, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { PublicPageShell } from '@/components/PublicPageShell';
import {
  ADMIN_EMAIL_DEFAULT,
  ADMIN_WHATSAPP_DEFAULT,
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
} from '@/lib/seed-data';

export default function ContactPage() {
  const waDisplay = formatWhatsappDisplay(ADMIN_WHATSAPP_DEFAULT);
  const waHref = buildAdminWhatsappUrl(ADMIN_WHATSAPP_DEFAULT);

  return (
    <PublicPageShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 sm:p-10 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C7EAF0] px-3 py-1 text-xs font-bold text-[#115959] dark:bg-[#1B4249] dark:text-[#8BE8E8]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Kontak Bisnis Resmi
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
            Hubungi Tim KaitoFin
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
            Punya pertanyaan seputar penggunaan aplikasi, paket Pro, atau dukungan teknis? Hubungi
            kami melalui saluran resmi di bawah ini.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E5D7C3] bg-white p-5 dark:border-[#3E362E] dark:bg-[#1E1A16]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C7EAF0] text-[#115959]">
                <Mail className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                Email Resmi
              </h2>
              <a
                href={`mailto:${ADMIN_EMAIL_DEFAULT}`}
                className="mt-1 block break-all text-sm font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
              >
                {ADMIN_EMAIL_DEFAULT}
              </a>
            </div>

            <div className="rounded-2xl border border-[#E5D7C3] bg-white p-5 dark:border-[#3E362E] dark:bg-[#1E1A16]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CDEEDD] text-[#14593C]">
                <MessageCircle className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                WhatsApp Admin Resmi
              </h2>
              <p className="mt-1 font-mono text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                {waDisplay}
              </p>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C]"
              >
                <MessageCircle className="h-4 w-4" />
                Hubungi Admin
              </a>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#EFE5D5] bg-white p-4 text-xs text-[#4A4036] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#D4C9BC]">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#177373] dark:text-[#5CD6D6]" />
            <div>
              <p className="font-bold text-[#2A231D] dark:text-[#F5EFE6]">Brand: KaitoFin</p>
              <p className="mt-0.5">
                Jam operasional dukungan belum ditetapkan secara resmi — pesan email dan WhatsApp
                akan direspons secepat mungkin pada hari kerja.
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-dashed border-[#C7B398] bg-[#FBF3E4]/70 p-4 text-xs text-[#4A4036] dark:border-[#52463A] dark:bg-[#1E1A16] dark:text-[#D4C9BC]">
            <p className="font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              [Perlu Dilengkapi Pemilik Sebelum Pengajuan Midtrans]
            </p>
            <p className="mt-1">
              Alamat kantor / domisili usaha, identitas badan usaha (CV/PT/Perorangan), dan jam
              operasional tetap belum diisi. Harap lengkapi informasi resmi sebelum verifikasi
              merchant Midtrans.
            </p>
          </div>
        </section>
      </div>
    </PublicPageShell>
  );
}
