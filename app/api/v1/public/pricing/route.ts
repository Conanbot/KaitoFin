import { NextResponse } from 'next/server';
import { getPublicPricingConfig } from '@/src/db/service.ts';
import { isMidtransConfigured } from '@/src/lib/midtrans.ts';

export const dynamic = 'force-dynamic';

export async function GET() {
  const pricing = await getPublicPricingConfig();
  return NextResponse.json(
    {
      data: {
        currency: 'IDR',
        planPrices: pricing.planPrices,
        adminWhatsapp: pricing.adminWhatsapp,
        midtransEnabled: pricing.midtransEnabled && isMidtransConfigured(),
        midtransConfigured: isMidtransConfigured(),
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
