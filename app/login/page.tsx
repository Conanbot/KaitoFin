import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { PublicPageShell } from '@/components/PublicPageShell';
import { AuthPageClient } from '@/components/AuthPageClient';

export const metadata: Metadata = {
  title: 'Login — KaitoFin',
  description:
    'Masuk ke akun KaitoFin Anda menggunakan Google untuk mengakses dashboard keuangan pribadi dan bisnis secara aman.',
};

export default function LoginPage() {
  return (
    <PublicPageShell>
      <Suspense
        fallback={
          <div className="py-12 text-center text-sm font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Memuat halaman login...
          </div>
        }
      >
        <AuthPageClient mode="login" />
      </Suspense>
    </PublicPageShell>
  );
}
