import React from 'react';
import type { Metadata } from 'next';
import { KaitoFinApp } from '@/components/KaitoFinApp';
import { requireAuthenticatedSession } from '@/src/lib/server-session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Transaksi — KaitoFin',
  robots: { index: false, follow: false },
};

export default async function TransactionsPage() {
  await requireAuthenticatedSession('/transactions');
  return <KaitoFinApp initialView="home" />;
}
