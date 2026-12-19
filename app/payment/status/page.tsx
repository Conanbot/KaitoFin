import React, { Suspense } from 'react';
import { PublicPageShell } from '@/components/PublicPageShell';
import { PaymentStatusClient } from '@/components/PaymentStatusClient';

export default function PaymentStatusPage() {
  return (
    <PublicPageShell>
      <Suspense
        fallback={
          <div className="py-12 text-center text-sm font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Memuat status pembayaran...
          </div>
        }
      >
        <PaymentStatusClient />
      </Suspense>
    </PublicPageShell>
  );
}
