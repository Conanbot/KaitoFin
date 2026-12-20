'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { KaitoFinLogo } from './KaitoFinLogo';
import { KaitoFinProvider, useKaitoFin, type AppView } from './KaitoFinProvider';
import { AppShell } from './AppShell';
import { LoginGate } from './LoginGate';
import { QuickRecordSheet } from './QuickRecordSheet';
import { HomeView } from './HomeView';
import { AssetsView } from './AssetsView';
import { ReportsView } from './ReportsView';
import { SettingsView } from './SettingsView';
import {
  BookmarksView,
  BudgetsView,
  CategoriesView,
  GoalsView,
  InvestmentsView,
  RecurringView,
  ReimburseView,
} from './FinancialToolsViews';
import {
  BusinessDashboardView,
  BusinessDirectoryView,
  BusinessInvoicesView,
  BusinessUpgradeGate,
} from './BusinessViews';
import { AdminView } from './AdminView';

function ActiveScreenRouter() {
  const { activeView, isProActive } = useKaitoFin();

  switch (activeView) {
    case 'home':
      return <HomeView />;
    case 'assets':
      return <AssetsView />;
    case 'reports':
      return <ReportsView />;
    case 'settings':
      return <SettingsView />;
    case 'budgets':
      return <BudgetsView />;
    case 'recurring':
      return <RecurringView />;
    case 'investments':
      return <InvestmentsView />;
    case 'goals':
      return <GoalsView />;
    case 'reimburse':
      return <ReimburseView />;
    case 'bookmarks':
      return <BookmarksView />;
    case 'categories':
      return <CategoriesView />;
    case 'business-dashboard':
      return <BusinessDashboardView />;
    case 'business-transactions':
      return isProActive ? <HomeView /> : <BusinessUpgradeGate />;
    case 'business-invoices':
      return <BusinessInvoicesView />;
    case 'business-reports':
      return isProActive ? <ReportsView /> : <BusinessUpgradeGate />;
    case 'business-customers':
      return <BusinessDirectoryView kind="customers" />;
    case 'business-products':
      return <BusinessDirectoryView kind="products" />;
    case 'admin':
      return <AdminView />;
    default:
      return <HomeView />;
  }
}

function AuthenticatedAppGate() {
  const { authLoading, authUser, cloudReady, refreshCloudState } = useKaitoFin();

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FBF3E4] px-4 text-[#2A231D] dark:bg-[#1E1A16] dark:text-[#F5EFE6]">
        <KaitoFinLogo variant="mark" className="h-12 w-12" badge />
        <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
          <Loader2 className="h-4 w-4 animate-spin text-[#1F8A8A]" />
          <span>Memeriksa sesi login...</span>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <LoginGate />;
  }

  if (!cloudReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FBF3E4] px-4 text-center text-[#2A231D] dark:bg-[#1E1A16] dark:text-[#F5EFE6]">
        <KaitoFinLogo variant="mark" className="h-12 w-12" badge />
        <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
          <Loader2 className="h-4 w-4 animate-spin text-[#1F8A8A]" />
          <span>Menyiapkan data keuangan akunmu...</span>
        </div>
        <button
          type="button"
          onClick={() => refreshCloudState()}
          className="mt-4 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-4 py-2 text-xs font-semibold text-[#2A231D] hover:bg-white dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
        >
          Coba Muat Ulang
        </button>
      </div>
    );
  }

  return (
    <>
      <AppShell>
        <ActiveScreenRouter />
      </AppShell>
      <QuickRecordSheet />
    </>
  );
}

export function KaitoFinApp({
  initialView = 'home',
}: {
  initialView?: import('./KaitoFinProvider').AppView;
}) {
  return (
    <KaitoFinProvider initialView={initialView}>
      <AuthenticatedAppGate />
    </KaitoFinProvider>
  );
}
