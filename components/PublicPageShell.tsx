import React from 'react';
import Link from 'next/link';
import { MessageCircle, Waves } from 'lucide-react';
import {
  ADMIN_EMAIL_DEFAULT,
  ADMIN_WHATSAPP_DEFAULT,
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
} from '@/lib/seed-data';

const NAV_LINKS = [
  { href: '/product', label: 'Produk & Layanan' },
  { href: '/pricing', label: 'Harga' },
  { href: '/contact', label: 'Kontak' },
];

const FOOTER_LINKS = [
  { href: '/product', label: 'Produk & Layanan' },
  { href: '/pricing', label: 'Harga Paket' },
  { href: '/terms', label: 'Syarat & Ketentuan' },
  { href: '/refund-policy', label: 'Kebijakan Pengembalian Dana' },
  { href: '/privacy-policy', label: 'Kebijakan Privasi' },
  { href: '/contact', label: 'Kontak Bisnis' },
];

export function PublicPageShell({
  children,
  adminWhatsapp = ADMIN_WHATSAPP_DEFAULT,
}: {
  children: React.ReactNode;
  adminWhatsapp?: string;
}) {
  const waDisplay = formatWhatsappDisplay(adminWhatsapp);
  const waHref = buildAdminWhatsappUrl(adminWhatsapp);

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF3E4] text-[#2A231D] dark:bg-[#1E1A16] dark:text-[#F5EFE6]">
      <header className="sticky top-0 z-20 border-b border-[#E5D7C3] bg-[#FFFAF0]/95 backdrop-blur-md dark:border-[#3A322A] dark:bg-[#2A2520]/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#177373]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#177373] text-white shadow-sm">
              <Waves className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight text-[#2A231D] dark:text-[#F5EFE6]">
              KaitoFin
            </span>
          </Link>

          <nav aria-label="Navigasi publik" className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm font-semibold text-[#4A4036] transition-colors hover:text-[#146E6E] dark:text-[#D4C9BC] dark:hover:text-[#5CD6D6]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-[#DFD2BE] bg-white px-3 text-xs font-semibold text-[#2A231D] hover:border-[#177373] sm:inline-flex dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[#177373] dark:text-[#5CD6D6]" />
              Bantuan
            </a>
            <Link
              href="/"
              className="inline-flex h-9 items-center rounded-xl bg-[#177373] px-4 text-xs font-bold text-white transition-colors hover:bg-[#125C5C]"
            >
              Masuk Aplikasi
            </Link>
          </div>
        </div>

        {/* Mobile Nav Links */}
        <nav
          aria-label="Navigasi publik mobile"
          className="flex items-center gap-4 overflow-x-auto border-t border-[#EFE5D5] px-4 py-2 md:hidden dark:border-[#342E28]"
        >
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="shrink-0 text-xs font-semibold text-[#4A4036] hover:text-[#146E6E] dark:text-[#D4C9BC]"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>

      <footer className="border-t border-[#E5D7C3] bg-[#FFFAF0] dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#177373] text-white">
                <Waves className="h-4 w-4" />
              </span>
              <span className="font-display text-base font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                KaitoFin
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
              Aplikasi pencatatan dan pengelolaan keuangan pribadi serta bisnis berbasis web. Mata uang
              pembayaran resmi: Rupiah (IDR / Rp).
            </p>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#5E5247] dark:text-[#C7BCAE]">
              Informasi & Kebijakan
            </p>
            <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-xs font-semibold">
              {FOOTER_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-[#4A4036] hover:text-[#146E6E] hover:underline dark:text-[#D4C9BC] dark:hover:text-[#5CD6D6]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#5E5247] dark:text-[#C7BCAE]">
              Kontak Resmi
            </p>
            <p className="mt-2.5 text-xs font-medium text-[#4A4036] dark:text-[#D4C9BC]">
              Email:{' '}
              <a
                href={`mailto:${ADMIN_EMAIL_DEFAULT}`}
                className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
              >
                {ADMIN_EMAIL_DEFAULT}
              </a>
            </p>
            <p className="mt-1 text-xs font-medium text-[#4A4036] dark:text-[#D4C9BC]">
              WhatsApp:{' '}
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
              >
                {waDisplay}
              </a>
            </p>
            <p className="mt-3 text-[11px] leading-relaxed text-[#5E5247] dark:text-[#C7BCAE]">
              KaitoFin bukan perangkat lunak akuntansi, pajak, atau penasihat keuangan resmi.
            </p>
          </div>
        </div>
        <div className="border-t border-[#EFE5D5] py-3 text-center text-[11px] font-medium text-[#5E5247] dark:border-[#342E28] dark:text-[#C7BCAE]">
          © {new Date().getFullYear()} KaitoFin. Seluruh hak cipta dilindungi.
        </div>
      </footer>
    </div>
  );
}
