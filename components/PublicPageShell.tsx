import React from 'react';
import Link from 'next/link';
import { KaitoFinLogo } from './KaitoFinLogo';
import {
  ADMIN_EMAIL_DEFAULT,
  ADMIN_WHATSAPP_DEFAULT,
  buildAdminWhatsappUrl,
  formatWhatsappDisplay,
} from '@/lib/seed-data';

const NAV_LINKS = [
  { href: '/product', label: 'Produk' },
  { href: '/pricing', label: 'Harga' },
  { href: '/contact', label: 'Kontak' },
  { href: '/login', label: 'Login' },
];

const FOOTER_PRODUCT_LINKS = [
  { href: '/', label: 'Beranda' },
  { href: '/product', label: 'Produk & Layanan' },
  { href: '/pricing', label: 'Harga Paket (IDR)' },
  { href: '/login', label: 'Masuk Akun' },
  { href: '/register', label: 'Daftar Gratis' },
];

const FOOTER_POLICY_LINKS = [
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
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <Link
            href="/"
            className="flex shrink-0 items-center whitespace-nowrap rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#177373]"
          >
            <KaitoFinLogo variant="full" className="h-8 w-auto" />
          </Link>

          <nav aria-label="Navigasi publik" className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="shrink-0 whitespace-nowrap text-sm font-semibold text-[#4A4036] transition-colors hover:text-[#146E6E] hover:underline underline-offset-4 dark:text-[#D4C9BC] dark:hover:text-[#5CD6D6]"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center">
            <Link
              href="/register"
              className="inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-xl bg-[#177373] px-4 text-xs font-bold text-white transition-colors hover:bg-[#125C5C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#177373] focus-visible:ring-offset-2"
            >
              Mulai Sekarang
            </Link>
          </div>
        </div>

        <nav
          aria-label="Navigasi publik mobile"
          className="flex items-center gap-5 overflow-x-auto border-t border-[#EFE5D5] px-4 py-2 md:hidden dark:border-[#342E28]"
        >
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#4A4036] hover:text-[#146E6E] dark:text-[#D4C9BC]"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>

      <footer className="border-t border-[#E5D7C3] bg-[#FFFAF0] dark:border-[#3A322A] dark:bg-[#2A2520]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
          <div>
            <KaitoFinLogo variant="full" className="h-7 w-auto" />
            <p className="mt-3 text-xs leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
              Aplikasi web pencatatan dan pengelolaan keuangan pribadi serta bisnis. Seluruh harga
              paket resmi ditetapkan dalam Rupiah (IDR).
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-[#5E5247] dark:text-[#C7BCAE]">
              Dikelola oleh Kaito Team (layanan digital di Indonesia). Bukan software akuntansi,
              pajak, atau penasihat keuangan resmi.
            </p>
          </div>

          <div>
            <p className="text-xs font-bold text-[#2A231D] dark:text-[#F5EFE6]">Layanan</p>
            <ul className="mt-3 space-y-2 text-xs font-semibold">
              {FOOTER_PRODUCT_LINKS.map((item) => (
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
            <p className="text-xs font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Kebijakan &amp; Legal
            </p>
            <ul className="mt-3 space-y-2 text-xs font-semibold">
              {FOOTER_POLICY_LINKS.map((item) => (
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
            <p className="text-xs font-bold text-[#2A231D] dark:text-[#F5EFE6]">Kontak Resmi</p>
            <div className="mt-3 space-y-1.5 text-xs text-[#4A4036] dark:text-[#D4C9BC]">
              <p>
                Email:{' '}
                <a
                  href={`mailto:${ADMIN_EMAIL_DEFAULT}`}
                  className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
                >
                  {ADMIN_EMAIL_DEFAULT}
                </a>
              </p>
              <p>
                WhatsApp Admin:{' '}
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
                >
                  {waDisplay}
                </a>
              </p>
              <p className="text-[11px] text-[#5E5247] dark:text-[#C7BCAE]">
                Jam layanan: 08.00 – 18.00 WIB · Operasional digital/online
              </p>
            </div>
          </div>
        </div>
        <div className="border-t border-[#EFE5D5] py-3.5 text-center text-[11px] font-medium text-[#5E5247] dark:border-[#342E28] dark:text-[#C7BCAE]">
          © {new Date().getFullYear()} KaitoFin. Seluruh hak cipta dilindungi.
        </div>
      </footer>
    </div>
  );
}
