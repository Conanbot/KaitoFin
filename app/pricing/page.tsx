import React from 'react';
import { PublicPageShell } from '@/components/PublicPageShell';
import { PricingClient } from '@/components/PricingClient';
import { getPublicPricingConfig } from '@/src/db/service.ts';
import { isMidtransConfigured } from '@/src/lib/midtrans.ts';

export const dynamic = 'force-dynamic';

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
