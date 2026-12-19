import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KaitoFin — Your Money, Clearly Managed',
  description:
    'Aplikasi keuangan pribadi dan bisnis mobile-first dengan pencatatan cepat, AI scan struk, input bahasa alami, dan laporan jernih.',
  openGraph: {
    title: 'KaitoFin — Your Money, Clearly Managed',
    description:
      'Aplikasi keuangan pribadi dan bisnis mobile-first dengan pencatatan cepat, AI scan struk, input bahasa alami, dan laporan jernih.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'KaitoFin — Your Money, Clearly Managed',
    description:
      'Aplikasi keuangan pribadi dan bisnis mobile-first dengan pencatatan cepat, AI scan struk, input bahasa alami, dan laporan jernih.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FBF3E4',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Nunito:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body
        className="min-h-screen bg-[#FBF3E4] text-[#3A322B] antialiased transition-colors duration-200 dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
