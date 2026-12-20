import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { PublicPageShell } from '@/components/PublicPageShell';
import { CheckoutClient } from '@/components/CheckoutClient';
import { getPublicPricingConfig } from '@/src/db/service.ts';
import { requireAuthenticatedSession } from '@/src/lib/server-session.ts';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Checkout Paket Pro — KaitoFin',
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  await requireAuthenticatedSession('/checkout');
  const pricing = await getPublicPricingConfig();
  return (
    <PublicPageShell adminWhatsapp={pricing.adminWhatsapp}>
      <Suspense
        fallback={
          <div className="py-12 text-center text-sm font-medium text-[#5E5247] dark:text-[#C7BCAE]">
            Memuat halaman pembayaran...
          </div>
        }
      >
        <CheckoutClient
          planPrices={pricing.planPrices}
          adminWhatsapp={pricing.adminWhatsapp}
          midtransEnabled={pricing.midtransEnabled && pricing.midtransConfigured}
          midtransConfigured={pricing.midtransConfigured}
          midtransMode={pricing.midtransMode}
        />
      </Suspense>
    </PublicPageShell>
  );
}
