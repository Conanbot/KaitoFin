import React from 'react';
import type { Metadata } from 'next';
import { KaitoFinApp } from '@/components/KaitoFinApp';
import { requireSuperAdminSession } from '@/src/lib/server-session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Panel Superadmin — KaitoFin',
  robots: { index: false, follow: false },
};

export default async function AdminCatchAllPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const currentPath = slug && slug.length > 0 ? `/admin/${slug.join('/')}` : '/admin';
  await requireSuperAdminSession(currentPath);
  return <KaitoFinApp initialView="admin" />;
}
