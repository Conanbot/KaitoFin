import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { PublicPageShell } from '@/components/PublicPageShell';
import { AuthPageClient } from '@/components/AuthPageClient';

export const metadata: Metadata = {
  title: 'Daftar Gratis — KaitoFin',
  description:
    'Buat akun KaitoFin gratis untuk mulai mencatat pemasukan, pengeluaran, aset, investasi, dan keuangan bisnis Anda.',
};

export default function RegisterPage() {
  return (
    <PublicPageShell>
      <Suspense
        fallback={
          <div className="py-12 text-center text-sm font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Memuat halaman pendaftaran...
          </div>
        }
      >
        <AuthPageClient mode="register" />
      </Suspense>
    </PublicPageShell>
  );
}
