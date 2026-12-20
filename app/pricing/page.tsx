import React from 'react';
import type { Metadata } from 'next';
import { PublicPageShell } from '@/components/PublicPageShell';
import { PricingClient } from '@/components/PricingClient';
import { getPublicPricingConfig } from '@/src/db/service.ts';
import { isMidtransConfigured } from '@/src/lib/midtrans.ts';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Harga Paket (IDR) — KaitoFin',
  description:
    'Daftar harga resmi KaitoFin dalam Rupiah (IDR): Free Personal Rp0 selamanya, Pro Bulanan Rp14.900, dan Pro Tahunan Rp149.000.',
};

export default async function PricingPage() {
  const pricing = await getPublicPricingConfig();
  return (
    <PublicPageShell adminWhatsapp={pricing.adminWhatsapp}>
      <PricingClient
        planPrices={pricing.planPrices}
        adminWhatsapp={pricing.adminWhatsapp}
        midtransEnabled={pricing.midtransEnabled && isMidtransConfigured()}
      />
    </PublicPageShell>
  );
}
