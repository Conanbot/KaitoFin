import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

async function resolveSiteOrigin(): Promise<string> {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const hdrs = await headers();
  const host = hdrs.get('x-forwarded-host') || hdrs.get('host') || 'localhost:3000';
  const proto = hdrs.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await resolveSiteOrigin();

  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/product',
          '/pricing',
          '/contact',
          '/terms',
          '/refund-policy',
          '/privacy-policy',
          '/login',
          '/register',
        ],
        disallow: [
          '/dashboard',
          '/transactions',
          '/assets',
          '/categories',
          '/investments',
          '/business',
          '/settings',
          '/admin',
          '/checkout',
          '/payment',
          '/api/',
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
