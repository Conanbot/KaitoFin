'use client';

import React, { useState } from 'react';
import {
  BarChart3,
  Bookmark,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PieChart,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  ScanLine,
  Settings,
  ShieldCheck,
  Sun,
  Tag,
  Target,
  TrendingUp,
  Users,
  Wallet,
  Waves,
  X,
} from 'lucide-react';
import { useKaitoFin, type AppView } from './KaitoFinProvider';
import type { PeriodPreset } from '@/lib/types';

interface NavItem {
  id: AppView;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PERSONAL_PRIMARY_NAV: NavItem[] = [
  { id: 'home', label: 'Ringkasan', shortLabel: 'Home', icon: Home },
  { id: 'assets', label: 'Aset & Rekening', shortLabel: 'Aset', icon: Wallet },
  { id: 'reports', label: 'Laporan', shortLabel: 'Laporan', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', shortLabel: 'Setelan', icon: Settings },
];

const PERSONAL_SHORTCUTS_NAV: NavItem[] = [
  { id: 'budgets', label: 'Anggaran', icon: PieChart },
  { id: 'recurring', label: 'Jadwal Rutin', icon: Repeat },
  { id: 'investments', label: 'Investasi', icon: TrendingUp },
  { id: 'goals', label: 'Target Tabungan', icon: Target },
  { id: 'reimburse', label: 'Reimburse', icon: RotateCcw },
  { id: 'bookmarks', label: 'Bookmark Cepat', icon: Bookmark },
  { id: 'categories', label: 'Kategori', icon: Tag },
];

const BUSINESS_PRIMARY_NAV: NavItem[] = [
  { id: 'business-dashboard', label: 'Dashboard Bisnis', shortLabel: 'Bisnis', icon: LayoutDashboard },
  { id: 'business-transactions', label: 'Transaksi Bisnis', shortLabel: 'Transaksi', icon: Receipt },
  { id: 'business-invoices', label: 'Invoice', shortLabel: 'Invoice', icon: FileText },
  { id: 'business-reports', label: 'Laporan P&L', shortLabel: 'Laporan', icon: BarChart3 },
];

const BUSINESS_SHORTCUTS_NAV: NavItem[] = [
  { id: 'assets', label: 'Rekening Usaha', icon: Wallet },
  { id: 'categories', label: 'Kategori Usaha', icon: Tag },
  { id: 'business-customers', label: 'Pelanggan', icon: Users },
  { id: 'business-products', label: 'Produk & Jasa', icon: Package },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

const VIEW_TITLES: Record<AppView, string> = {
  home: 'Ringkasan Keuangan',
  assets: 'Aset & Kekayaan Bersih',
  reports: 'Laporan Keuangan',
  settings: 'Pengaturan',
  budgets: 'Anggaran Bulanan',
  recurring: 'Tagihan & Jadwal Rutin',
  investments: 'Portofolio Investasi',
  goals: 'Target Tabungan',
  reimburse: 'Daftar Reimburse',
  bookmarks: 'Templat & Bookmark',
  categories: 'Kelola Kategori',
  'business-dashboard': 'Dashboard Bisnis',
  'business-transactions': 'Transaksi Bisnis',
  'business-invoices': 'Manajemen Invoice',
  'business-reports': 'Laporan Laba Rugi & Arus Kas',
  'business-customers': 'Daftar Pelanggan',
  'business-products': 'Katalog Produk & Jasa',
  admin: 'Admin Dashboard',
};

const MOBILE_VIEW_TITLES: Record<AppView, string> = {
  home: 'Ringkasan',
  assets: 'Aset & Saldo',
  reports: 'Laporan',
  settings: 'Pengaturan',
  budgets: 'Anggaran',
  recurring: 'Jadwal Rutin',
  investments: 'Investasi',
  goals: 'Target',
  reimburse: 'Reimburse',
  bookmarks: 'Bookmark',
  categories: 'Kategori',
  'business-dashboard': 'Bisnis',
  'business-transactions': 'Transaksi',
  'business-invoices': 'Invoice',
  'business-reports': 'Laporan P&L',
  'business-customers': 'Pelanggan',
  'business-products': 'Produk',
  admin: 'Admin',
};

const PERIOD_OPTIONS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'month', label: 'Bulan Ini' },
  { value: 'last_month', label: 'Bulan Lalu' },
  { value: 'week', label: 'Minggu Ini' },
  { value: 'today', label: 'Hari Ini' },
  { value: 'year', label: 'Tahun Ini' },
  { value: 'all', label: 'Semua' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    activeView,
    setActiveView,
    periodPreset,
    setPeriodPreset,
    activeWorkspaceType,
    isProActive,
    openRecordSheet,
    switchWorkspace,
    updateProfileSettings,
    handleSignOut,
    toast,
  } = useKaitoFin();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [shortcutsExpanded, setShortcutsExpanded] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);

  const isBusinessView = activeView.startsWith('business-') || activeWorkspaceType === 'business';
  const primaryNav = isBusinessView ? BUSINESS_PRIMARY_NAV : PERSONAL_PRIMARY_NAV;
  const shortcutNav = isBusinessView ? BUSINESS_SHORTCUTS_NAV : PERSONAL_SHORTCUTS_NAV;

  const navigate = (v: AppView) => {
    setActiveView(v);
    setMobileMenuOpen(false);
    setFabMenuOpen(false);
  };

  const showPeriodControl =
    activeView === 'home' ||
    activeView === 'reports' ||
    activeView === 'budgets' ||
    activeView === 'business-dashboard' ||
    activeView === 'business-transactions' ||
    activeView === 'business-reports';

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        isBusinessView
          ? 'bg-[#EEF6FA] dark:bg-[#162026]'
          : 'bg-[#FBF3E4] dark:bg-[#1E1A16]'
      }`}
    >
      {/* DESKTOP SIDEBAR (>= 1024px) */}
      <aside
        aria-label="Navigasi Utama"
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r transition-all duration-200 lg:flex ${
          sidebarCollapsed ? 'w-[80px]' : 'w-[264px]'
        } ${
          isBusinessView
            ? 'border-[#CFE3EE] bg-[#F7FBFD] dark:border-[#253742] dark:bg-[#1C2A32]'
            : 'border-[#EDE1CE] bg-[#FFFAF0] dark:border-[#3A322A] dark:bg-[#2A2520]'
        }`}
      >
        {/* Brand Row */}
        <div className="flex h-16 items-center justify-between px-4">
          <button
            type="button"
            onClick={() => switchWorkspace('personal')}
            className="flex items-center gap-2.5 overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F8A8A] rounded-xl p-1"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1F8A8A] text-white shadow-sm">
              <Waves className="h-5 w-5" />
            </span>
            {!sidebarCollapsed && (
              <span className="font-display text-xl font-extrabold tracking-tight text-[#2A231D] dark:text-[#F5EFE6] whitespace-nowrap">
                KaitoFin
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F2E7D3] dark:text-[#C7BCAE] dark:hover:bg-[#38312A]"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Workspace Switcher */}
        <div className="px-3 pb-3">
          {!sidebarCollapsed ? (
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[#F3E9D8]/80 p-1 dark:bg-[#1E1A16]">
              <button
                type="button"
                onClick={() => switchWorkspace('personal')}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  !isBusinessView
                    ? 'bg-[#FFFAF0] text-[#146E6E] shadow-sm dark:bg-[#2F2923] dark:text-[#5CD6D6]'
                    : 'text-[#5E5247] hover:text-[#2A231D] dark:text-[#C7BCAE]'
                }`}
              >
                <Wallet className="h-3.5 w-3.5" />
                Personal
              </button>
              <button
                type="button"
                onClick={() => switchWorkspace('business')}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isBusinessView
                    ? 'bg-[#177373] text-white shadow-sm'
                    : 'text-[#5E5247] hover:text-[#2A231D] dark:text-[#C7BCAE]'
                }`}
              >
                <Briefcase className="h-3.5 w-3.5" />
                Bisnis
                {!isProActive && <Crown className="h-3 w-3 text-[#C2820A]" />}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => switchWorkspace(isBusinessView ? 'personal' : 'business')}
              aria-label="Ganti Workspace Personal atau Bisnis"
              title={isBusinessView ? 'Mode Bisnis (klik ke Personal)' : 'Mode Personal (klik ke Bisnis)'}
              className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3E9D8] text-[#146E6E] dark:bg-[#1E1A16] dark:text-[#5CD6D6]"
            >
              {isBusinessView ? <Briefcase className="h-4 w-4" /> : <Wallet className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Primary Action Button */}
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => openRecordSheet({ mode: 'manual', type: 'expense' })}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#177373] px-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#125C5C] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span className="whitespace-nowrap">Catat Transaksi</span>}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#1F8A8A]/14 text-[#146E6E] font-semibold dark:bg-[#4FC3C3]/15 dark:text-[#5CD6D6]'
                    : 'text-[#4A4036] hover:bg-[#F3E9D8]/70 hover:text-[#2A231D] dark:text-[#D4C9BC] dark:hover:bg-[#352E28]'
                } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}

          {/* Collapsible Shortcuts */}
          <div className="pt-3">
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setShortcutsExpanded((e) => !e)}
                className="flex w-full items-center justify-between px-3 py-1.5 text-xs font-semibold text-[#5E5247] hover:text-[#2A231D] dark:text-[#BDB0A2]"
              >
                <span>Pintasan</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${shortcutsExpanded ? '' : '-rotate-90'}`}
                />
              </button>
            )}
            {(shortcutsExpanded || sidebarCollapsed) && (
              <div className="mt-1 space-y-0.5">
                {shortcutNav.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[#1F8A8A]/14 text-[#146E6E] font-semibold dark:bg-[#4FC3C3]/15 dark:text-[#5CD6D6]'
                          : 'text-[#4A4036] hover:bg-[#F3E9D8]/60 hover:text-[#2A231D] dark:text-[#C7BCAE] dark:hover:bg-[#352E28]'
                      } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon className="h-[17px] w-[17px] shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
                {state.profile.isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate('admin')}
                    title={sidebarCollapsed ? 'Admin Dashboard' : undefined}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                      activeView === 'admin'
                        ? 'bg-[#1F8A8A]/14 text-[#146E6E] font-semibold dark:bg-[#4FC3C3]/15 dark:text-[#5CD6D6]'
                        : 'text-[#4A4036] hover:bg-[#F3E9D8]/60 hover:text-[#2A231D] dark:text-[#C7BCAE] dark:hover:bg-[#352E28]'
                    } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
                  >
                    <ShieldCheck className="h-[17px] w-[17px] shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Admin Panel</span>}
                  </button>
                )}
              </div>
            )}
          </div>
        </nav>

        {/* Bottom Account Area */}
        <div className="border-t border-[#EDE1CE] p-3 dark:border-[#3A322A]">
          <div className={`flex items-center gap-2.5 ${sidebarCollapsed ? 'justify-center' : ''}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#C7EAF0] text-sm font-bold text-[#146E6E]">
              {(state.profile.displayName || 'K').charAt(0).toUpperCase()}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
                  {state.profile.displayName}
                </p>
                <p className="truncate text-[11px] font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                  {isProActive ? 'Paket Pro Aktif' : 'Personal Gratis'}
                </p>
              </div>
            )}
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Keluar"
                title="Keluar"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8] dark:text-[#C7BCAE] dark:hover:bg-[#352E28]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div
        className={`flex min-h-screen flex-col transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-[80px]' : 'lg:pl-[264px]'
        }`}
      >
        {/* DESKTOP TOP HEADER (>= 1024px) */}
        <header
          className={`sticky top-0 z-20 hidden h-16 items-center justify-between gap-6 border-b px-6 backdrop-blur-md lg:flex ${
            isBusinessView
              ? 'border-[#CFE3EE] bg-[#EEF6FA]/90 dark:border-[#253742] dark:bg-[#162026]/90'
              : 'border-[#EDE1CE] bg-[#FBF3E4]/90 dark:border-[#3A322A] dark:bg-[#1E1A16]/90'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-display text-lg font-bold text-[#2A231D] dark:text-[#F5EFE6] truncate">
              {VIEW_TITLES[activeView]}
            </h1>
            <span className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE] whitespace-nowrap">
              · {isBusinessView ? 'Mode Bisnis' : 'Mode Personal'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {showPeriodControl && (
              <select
                aria-label="Pilih periode"
                value={periodPreset}
                onChange={(e) => setPeriodPreset(e.target.value as PeriodPreset)}
                className="h-9 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-xs font-semibold text-[#2A231D] focus:border-[#1F8A8A] focus:outline-none dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
              >
                {PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => updateProfileSettings({ hideAmounts: !state.profile.hideAmounts })}
              aria-label={state.profile.hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              title={state.profile.hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] text-[#4A4036] hover:text-[#1F8A8A] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#D4C9BC]"
            >
              {state.profile.hideAmounts ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => updateProfileSettings({ darkMode: !state.profile.darkMode })}
              aria-label={state.profile.darkMode ? 'Mode Terang' : 'Mode Gelap'}
              title={state.profile.darkMode ? 'Mode Terang' : 'Mode Gelap'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] text-[#4A4036] hover:text-[#1F8A8A] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#D4C9BC]"
            >
              {state.profile.darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => openRecordSheet({ mode: 'scan' })}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-[#1F8A8A]/30 bg-[#C7EAF0]/70 px-3 text-xs font-semibold text-[#115959] transition-colors hover:bg-[#C7EAF0] dark:border-[#4FC3C3]/30 dark:bg-[#1F8A8A]/25 dark:text-[#8BE8E8] whitespace-nowrap shrink-0"
            >
              <ScanLine className="h-3.5 w-3.5" />
              Scan Struk
            </button>
          </div>
        </header>

        {/* MOBILE STICKY TOP BAR (< 1024px, compact 56px) */}
        <header
          className={`sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b px-4 backdrop-blur-md lg:hidden ${
            isBusinessView
              ? 'border-[#CFE3EE] bg-[#EEF6FA]/95 dark:border-[#253742] dark:bg-[#162026]/95'
              : 'border-[#EDE1CE] bg-[#FBF3E4]/95 dark:border-[#3A322A] dark:bg-[#1E1A16]/95'
          }`}
        >
          <button
            type="button"
            onClick={() => switchWorkspace(isBusinessView ? 'personal' : 'business')}
            aria-label="Ganti Workspace Personal atau Bisnis"
            className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-bold whitespace-nowrap shrink-0 ${
              isBusinessView
                ? 'bg-[#1F8A8A] text-white'
                : 'bg-[#FFFAF0] text-[#2A231D] border border-[#DFD2BE] dark:bg-[#2A2520] dark:text-[#F5EFE6] dark:border-[#3E362E]'
            }`}
          >
            <Waves className={`h-3.5 w-3.5 shrink-0 ${isBusinessView ? 'text-white' : 'text-[#1F8A8A]'}`} />
            <span>{isBusinessView ? 'Bisnis' : 'Personal'}</span>
          </button>

          <h1 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6] truncate">
            {MOBILE_VIEW_TITLES[activeView]}
          </h1>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => updateProfileSettings({ hideAmounts: !state.profile.hideAmounts })}
              aria-label={state.profile.hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#4A4036] dark:text-[#D4C9BC]"
            >
              {state.profile.hideAmounts ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu pintasan"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#2A231D] dark:text-[#F5EFE6]"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* MAIN CONTENT VIEWPORT */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-28 sm:px-6 lg:pt-6 lg:pb-12">
          {children}
        </main>
      </div>

      {/* MOBILE FLOATING PILL BOTTOM NAV + CENTERED FAB (< 1024px) */}
      <nav
        aria-label="Navigasi Bawah Mobile"
        className="fixed inset-x-3 bottom-3 z-30 lg:hidden"
      >
        {/* Quick FAB action pop-up */}
        {fabMenuOpen && (
          <div className="mb-3 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFabMenuOpen(false);
                openRecordSheet({ mode: 'manual', type: 'expense' });
              }}
              className="flex h-11 items-center gap-1.5 rounded-full bg-[#2A231D] px-4 text-xs font-semibold text-white shadow-lg dark:bg-[#F5EFE6] dark:text-[#1E1A16]"
            >
              <Plus className="h-4 w-4" />
              Catat Cepat
            </button>
            <button
              type="button"
              onClick={() => {
                setFabMenuOpen(false);
                openRecordSheet({ mode: 'scan' });
              }}
              className="flex h-11 items-center gap-1.5 rounded-full bg-[#1F8A8A] px-4 text-xs font-semibold text-white shadow-lg"
            >
              <ScanLine className="h-4 w-4" />
              Scan Struk
            </button>
            <button
              type="button"
              onClick={() => {
                setFabMenuOpen(false);
                openRecordSheet({ mode: 'nl' });
              }}
              className="flex h-11 items-center gap-1.5 rounded-full bg-[#FFFAF0] px-4 text-xs font-semibold text-[#2A231D] border border-[#DFD2BE] shadow-lg dark:bg-[#2A2520] dark:text-[#F5EFE6] dark:border-[#3E362E]"
            >
              Ketik Bebas
            </button>
          </div>
        )}

        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center rounded-full border border-[#E6D9C5] bg-[#FFFAF0]/95 px-2 shadow-[0_6px_24px_rgba(42,35,29,0.12)] backdrop-blur-md dark:border-[#3E362E] dark:bg-[#2A2520]/95">
          {primaryNav.slice(0, 2).map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-full py-1 transition-colors ${
                  active ? 'text-[#146E6E] dark:text-[#5CD6D6]' : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="mt-0.5 text-[10px] font-semibold leading-none whitespace-nowrap">
                  {item.shortLabel || item.label}
                </span>
              </button>
            );
          })}

          {/* Centered FAB */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setFabMenuOpen((o) => !o)}
              aria-label="Catat transaksi atau scan struk"
              aria-expanded={fabMenuOpen}
              className={`-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-[#177373] text-white shadow-[0_8px_20px_rgba(23,115,115,0.38)] transition-transform active:scale-95 ${
                fabMenuOpen ? 'rotate-45 bg-[#2A231D]' : ''
              }`}
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>

          {primaryNav.slice(2, 4).map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-full py-1 transition-colors ${
                  active ? 'text-[#146E6E] dark:text-[#5CD6D6]' : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="mt-0.5 text-[10px] font-semibold leading-none whitespace-nowrap">
                  {item.shortLabel || item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* MOBILE COLLAPSIBLE MENU DRAWER */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs lg:hidden">
          <div
            role="dialog"
            aria-label="Menu Pintasan KaitoFin"
            className="flex h-full w-[82%] max-w-xs flex-col bg-[#FFFAF0] p-5 shadow-2xl dark:bg-[#2A2520]"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#EDE1CE] dark:border-[#3A322A]">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1F8A8A] text-white">
                  <Waves className="h-4 w-4" />
                </span>
                <span className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                  KaitoFin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[#5E5247] dark:text-[#C7BCAE]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Workspace Switcher */}
            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F3E9D8] p-1 dark:bg-[#1E1A16]">
              <button
                type="button"
                onClick={() => {
                  switchWorkspace('personal');
                  setMobileMenuOpen(false);
                }}
                className={`rounded-xl py-2.5 text-xs font-semibold ${
                  !isBusinessView
                    ? 'bg-[#FFFAF0] text-[#146E6E] shadow-xs dark:bg-[#2F2923] dark:text-[#5CD6D6]'
                    : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                Personal
              </button>
              <button
                type="button"
                onClick={() => {
                  switchWorkspace('business');
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center justify-center gap-1 rounded-xl py-2.5 text-xs font-semibold ${
                  isBusinessView ? 'bg-[#1F8A8A] text-white shadow-xs' : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                Bisnis {!isProActive && <Crown className="h-3 w-3 text-[#C2820A]" />}
              </button>
            </div>

            <div className="mt-5 flex-1 overflow-y-auto space-y-1">
              <p className="px-2 pb-1 text-xs font-semibold text-[#5E5247] dark:text-[#BDB0A2]">
                Pintasan Fitur
              </p>
              {shortcutNav.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium ${
                      active
                        ? 'bg-[#1F8A8A]/14 text-[#146E6E] font-semibold dark:text-[#5CD6D6]'
                        : 'text-[#4A4036] hover:bg-[#F3E9D8]/60 dark:text-[#D4C9BC] dark:hover:bg-[#352E28]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {state.profile.isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium ${
                    activeView === 'admin'
                      ? 'bg-[#1F8A8A]/14 text-[#146E6E] font-semibold dark:text-[#5CD6D6]'
                      : 'text-[#4A4036] dark:text-[#D4C9BC]'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Admin Panel</span>
                </button>
              )}
            </div>

            <div className="mt-4 space-y-2 border-t border-[#EDE1CE] pt-4 dark:border-[#3A322A]">
              <button
                type="button"
                onClick={() => updateProfileSettings({ darkMode: !state.profile.darkMode })}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 text-sm font-medium text-[#4A4036] hover:bg-[#F3E9D8]/60 dark:text-[#D4C9BC]"
              >
                <span>{state.profile.darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
                {state.profile.darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[#B43D36] dark:text-[#F48A84]"
              >
                <LogOut className="h-4 w-4" />
                <span>Keluar ({state.profile.displayName})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 bottom-24 z-50 max-w-sm rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-lg lg:bottom-6 ${
            toast.tone === 'error'
              ? 'bg-[#B43D36]'
              : toast.tone === 'info'
                ? 'bg-[#466799]'
                : 'bg-[#1F8A8A]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
