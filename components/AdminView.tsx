'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  CreditCard,
  Crown,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useKaitoFin } from './KaitoFinProvider';
import { authFetch } from '@/src/lib/firebase';
import { formatMoney } from '@/lib/finance';
import { formatWhatsappDisplay, normalizeWhatsappNumber } from '@/lib/seed-data';
import type {
  AdminOverviewData,
  AdminPaymentSummary,
  AdminUserSummary,
} from '@/src/lib/handlers/admin';

type AdminTab = 'users' | 'payments' | 'logs' | 'settings';
type UserFilter = 'all' | 'pro' | 'free' | 'expired';
type LogFilter = 'all' | 'admin' | 'payment' | 'transaction';

function formatWib(iso: string | null): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 10);
}

function addMonthsToDateInput(baseIso: string | null, months: number): string {
  const base =
    baseIso && new Date(baseIso).getTime() > Date.now()
      ? new Date(baseIso)
      : new Date();
  base.setMonth(base.getMonth() + months);
  return base.toISOString().slice(0, 10);
}

const PAYMENT_BADGE: Record<AdminPaymentSummary['status'], { label: string; cls: string }> = {
  settlement: {
    label: 'Lunas',
    cls: 'bg-[#CDEEDD] text-[#14593C] dark:bg-[#1E4735] dark:text-[#7CE0B5]',
  },
  pending: {
    label: 'Pending',
    cls: 'bg-[#FFE9A8] text-[#5C4100] dark:bg-[#5E480F] dark:text-[#FFE9A8]',
  },
  expire: {
    label: 'Expired',
    cls: 'bg-[#EFE5D5] text-[#4A4036] dark:bg-[#3A322A] dark:text-[#D4C9BC]',
  },
  cancel: {
    label: 'Batal',
    cls: 'bg-[#EFE5D5] text-[#4A4036] dark:bg-[#3A322A] dark:text-[#D4C9BC]',
  },
  deny: {
    label: 'Ditolak',
    cls: 'bg-[#F8D3DE] text-[#8C251F] dark:bg-[#4A1F1D] dark:text-[#FFB3AE]',
  },
  failure: {
    label: 'Gagal',
    cls: 'bg-[#F8D3DE] text-[#8C251F] dark:bg-[#4A1F1D] dark:text-[#FFB3AE]',
  },
};

export function AdminView() {
  const {
    state,
    activateSubscriptionRequest,
    updateAppSettings,
    refreshCloudState,
    showToast,
  } = useKaitoFin();

  const [tab, setTab] = useState<AdminTab>('users');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [logSearch, setLogSearch] = useState('');
  const [logFilter, setLogFilter] = useState<LogFilter>('all');

  // Edit Pro Modal
  const [editingUser, setEditingUser] = useState<AdminUserSummary | null>(null);
  const [editPlan, setEditPlan] = useState<'free' | 'pro'>('pro');
  const [editBilling, setEditBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [editStatus, setEditStatus] = useState<'active' | 'expired' | 'cancelled'>('active');
  const [editEndsAt, setEditEndsAt] = useState('');
  const [editRef, setEditRef] = useState('');

  // Revoke Pro Confirmation Modal
  const [revokeTarget, setRevokeTarget] = useState<AdminUserSummary | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  // Delete Payment Confirmation Modal
  const [deletePayTarget, setDeletePayTarget] = useState<AdminPaymentSummary | null>(null);

  // App Settings State (derived overrides so UI always stays synced with server state)
  const [editedMonthlyPrice, setEditedMonthlyPrice] = useState<string | null>(null);
  const [editedYearlyPrice, setEditedYearlyPrice] = useState<string | null>(null);
  const [editedWaNumber, setEditedWaNumber] = useState<string | null>(null);
  const [editedFreeLimit, setEditedFreeLimit] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingMidtrans, setSavingMidtrans] = useState(false);

  const monthlyPrice = editedMonthlyPrice ?? String(state.appSettings.plan_prices.pro_monthly);
  const yearlyPrice = editedYearlyPrice ?? String(state.appSettings.plan_prices.pro_yearly);
  const waNumber = editedWaNumber ?? state.appSettings.admin_whatsapp;
  const freeLimit = editedFreeLimit ?? String(state.appSettings.free_ai_daily_limit);
  const serverMidtransEnabled = overview?.midtransStatus.enabled ?? Boolean(state.appSettings.midtrans_enabled);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/v1/admin/overview');
      const json = (await res.json().catch(() => ({}))) as {
        data?: AdminOverviewData;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        setErrorMsg(json.error?.message || 'Gagal memuat data admin panel.');
        return;
      }
      setOverview(json.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal terhubung ke server admin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!state.profile.isAdmin) return;
    let active = true;
    (async () => {
      try {
        const res = await authFetch('/api/v1/admin/overview');
        const json = (await res.json().catch(() => ({}))) as {
          data?: AdminOverviewData;
          error?: { message?: string };
        };
        if (!active) return;
        if (!res.ok || !json.data) {
          setErrorMsg(json.error?.message || 'Gagal memuat data admin panel.');
          return;
        }
        setOverview(json.data);
      } catch (err) {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Gagal terhubung ke server admin.');
      }
    })();
    return () => {
      active = false;
    };
  }, [state.profile.isAdmin]);

  const runManage = async (payload: Record<string, unknown>, successMsg: string) => {
    setBusyId(String(payload.userId || payload.paymentId || payload.orderId || payload.requestId || 'global'));
    try {
      const res = await authFetch('/api/v1/admin/manage', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        showToast(json.error?.message || 'Gagal menjalankan aksi admin.', 'error');
        return false;
      }
      showToast(successMsg);
      await Promise.all([loadOverview(), refreshCloudState()]);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const openEditModal = (u: AdminUserSummary) => {
    setEditingUser(u);
    setEditPlan(u.subscription.plan);
    setEditBilling(u.subscription.billingPeriod || 'monthly');
    setEditStatus(u.subscription.status);
    setEditEndsAt(
      u.subscription.endsAt
        ? toDateInputValue(u.subscription.endsAt)
        : addMonthsToDateInput(null, 1)
    );
    setEditRef(u.subscription.paymentRef || '');
  };

  const filteredUsers = useMemo(() => {
    const rows = overview?.users || [];
    const q = userSearch.trim().toLowerCase();
    return rows.filter((u) => {
      const isPro = u.subscription.plan === 'pro' && u.subscription.status === 'active';
      const isExpired = u.subscription.status === 'expired' || u.subscription.status === 'cancelled';
      if (userFilter === 'pro' && !isPro) return false;
      if (userFilter === 'free' && (u.subscription.plan !== 'free' || isExpired)) return false;
      if (userFilter === 'expired' && !isExpired) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        (u.subscription.paymentRef || '').toLowerCase().includes(q)
      );
    });
  }, [overview, userSearch, userFilter]);

  const filteredLogs = useMemo(() => {
    const rows = overview?.auditLogs || [];
    const q = logSearch.trim().toLowerCase();
    return rows.filter((l) => {
      if (logFilter === 'admin' && !l.action.startsWith('admin.')) return false;
      if (logFilter === 'payment' && !l.action.includes('payment') && !l.action.includes('subscription')) return false;
      if (logFilter === 'transaction' && !l.action.startsWith('transaction.')) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.entity.toLowerCase().includes(q) ||
        (l.entityId || '').toLowerCase().includes(q) ||
        JSON.stringify(l.details || {}).toLowerCase().includes(q)
      );
    });
  }, [overview, logSearch, logFilter]);

  if (!state.profile.isAdmin) {
    return (
      <div className="rounded-3xl border border-[#C2574F]/35 bg-[#FFFAF0] p-6 text-center dark:bg-[#2A2520]">
        <p className="text-sm font-bold text-[#B8433B] dark:text-[#F09A92]">Akses Ditolak (403)</p>
        <p className="mt-1 text-xs text-[#5E5247] dark:text-[#D2C5B6]">
          Halaman ini hanya tersedia untuk akun Google admin resmi KaitoFin.
        </p>
      </div>
    );
  }

  const normalizedPreview = normalizeWhatsappNumber(waNumber);
  const formattedPreview = formatWhatsappDisplay(normalizedPreview);
  const stats = overview?.stats;
  const midStatus = overview?.midtransStatus;

  return (
    <div className="space-y-5">
      {/* Privacy & Refresh Banner */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-[#C7EAF0]/65 p-4 text-xs text-[#144747] dark:bg-[#1C2A32] dark:text-[#CBE0EB]">
        <div className="flex items-start gap-2.5 max-w-2xl">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">Panel Administrator KaitoFin</p>
            <p className="mt-0.5">
              Kelola status Pro pengguna, pembayaran Midtrans, audit log aktivitas, dan pengaturan aplikasi —
              tanpa akses ke transaksi keuangan pribadi, saldo, atau foto struk pengguna.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={loadOverview}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#177373] px-3.5 text-xs font-bold text-white hover:bg-[#125C5C] disabled:opacity-55"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </button>
      </div>

      {overview?.schemaWarning && (
        <p
          role="alert"
          className="rounded-2xl border border-[#D4AF49] bg-[#FFF8E1] p-3.5 text-xs font-semibold text-[#5A3F00] dark:border-[#6A541A] dark:bg-[#332A16] dark:text-[#FFE9A8]"
        >
          {overview.schemaWarning}
        </p>
      )}

      {errorMsg && (
        <p
          role="alert"
          className="rounded-2xl border border-[#B43D36]/30 bg-[#B43D36]/10 p-3.5 text-xs font-semibold text-[#8C251F] dark:text-[#FFD1CE]"
        >
          {errorMsg}
        </p>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#EDE1CE] bg-[#FFFAF0] p-4 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">Total Pengguna</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
            {stats ? stats.totalUsers : '—'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTab('users');
            setUserFilter('pro');
          }}
          className="rounded-2xl border border-[#EDE1CE] bg-[#FFFAF0] p-4 text-left transition-colors hover:border-[#177373] dark:border-[#3A322A] dark:bg-[#2A2520] dark:hover:border-[#5CD6D6]"
        >
          <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">Pengguna Pro Aktif</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#146E6E] tabular-nums dark:text-[#5CD6D6]">
            {stats ? stats.activeProUsers : '—'}
          </p>
        </button>
        <div className="rounded-2xl border border-[#EDE1CE] bg-[#FFFAF0] p-4 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">Pendapatan Lunas (IDR)</p>
          <p className="mt-1 font-mono text-xl font-extrabold text-[#237A4B] tabular-nums dark:text-[#76E0A6]">
            {stats ? formatMoney(stats.totalRevenueIdr) : '—'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTab('logs')}
          className="rounded-2xl border border-[#EDE1CE] bg-[#FFFAF0] p-4 text-left transition-colors hover:border-[#177373] dark:border-[#3A322A] dark:bg-[#2A2520] dark:hover:border-[#5CD6D6]"
        >
          <p className="text-[11px] font-semibold text-[#5E5247] dark:text-[#C7BCAE]">Audit Log Tercatat</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
            {stats ? stats.totalAuditLogs : '—'}
          </p>
        </button>
      </section>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-[#F3E9D8] p-1.5 dark:bg-[#2A2520]">
        {(
          [
            { id: 'users', label: 'Pengguna & Pro', icon: Users },
            { id: 'payments', label: 'Pembayaran Midtrans', icon: CreditCard },
            { id: 'logs', label: 'Audit Log', icon: Activity },
            { id: 'settings', label: 'Pengaturan', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#FFFAF0] text-[#146E6E] shadow-xs dark:bg-[#1E1A16] dark:text-[#5CD6D6]'
                  : 'text-[#4A4036] hover:text-[#2A231D] dark:text-[#C7BCAE]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: USERS & PRO MANAGEMENT */}
      {tab === 'users' && (
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 space-y-4 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Daftar Pengguna & Langganan Pro ({filteredUsers.length})
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'pro', label: 'Pro Aktif' },
                  { id: 'free', label: 'Free' },
                  { id: 'expired', label: 'Nonaktif/Expired' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserFilter(f.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    userFilter === f.id
                      ? 'bg-[#177373] text-white'
                      : 'border border-[#DFD2BE] bg-white text-[#4A4036] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#D4C9BC]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5E5247] dark:text-[#C7BCAE]" />
            <input
              type="search"
              placeholder="Cari email, nama, atau referensi pembayaran..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white pr-4 pl-10 text-xs font-medium text-[#2A231D] placeholder:text-[#66594C] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6] dark:placeholder:text-[#ABA093]"
            />
          </div>

          {loading && !overview ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs font-semibold text-[#5E5247] dark:text-[#C7BCAE]">
              <Loader2 className="h-4 w-4 animate-spin text-[#177373]" />
              Memuat daftar pengguna...
            </div>
          ) : filteredUsers.length === 0 ? (
            <p className="py-8 text-center text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Tidak ada pengguna yang cocok dengan filter.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredUsers.map((u) => {
                const isPro = u.subscription.plan === 'pro' && u.subscription.status === 'active';
                return (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EFE5D5] bg-white p-4 dark:border-[#3A322A] dark:bg-[#221E1A]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                          {u.displayName}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            isPro
                              ? 'bg-[#CDEEDD] text-[#14593C] dark:bg-[#1E4735] dark:text-[#7CE0B5]'
                              : u.subscription.status === 'expired' || u.subscription.status === 'cancelled'
                                ? 'bg-[#F8D3DE] text-[#8C251F] dark:bg-[#4A1F1D] dark:text-[#FFB3AE]'
                                : 'bg-[#EFE5D5] text-[#4A4036] dark:bg-[#3A322A] dark:text-[#D4C9BC]'
                          }`}
                        >
                          {isPro && <Crown className="h-3 w-3" />}
                          {isPro
                            ? `PRO ${u.subscription.billingPeriod === 'yearly' ? 'TAHUNAN' : 'BULANAN'}`
                            : u.subscription.status === 'expired'
                              ? 'EXPIRED'
                              : u.subscription.status === 'cancelled'
                                ? 'DICABUT'
                                : 'FREE'}
                        </span>
                        {u.isAdmin && (
                          <span className="rounded-full bg-[#C7EAF0] px-2 py-0.5 text-[10px] font-bold text-[#115959]">
                            ADMIN
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                        {u.email}
                      </p>
                      <p className="mt-1 text-[11px] text-[#5E5247] dark:text-[#C7BCAE]">
                        AI hari ini: <strong className="font-mono">{u.aiUsedToday}</strong>
                        {' · '}Sumber: <strong>{u.subscription.source}</strong>
                        {u.subscription.endsAt ? ` · Berlaku s/d ${formatWib(u.subscription.endsAt)}` : ''}
                        {u.subscription.paymentRef ? ` · Ref: ${u.subscription.paymentRef}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-xs font-bold text-[#2A231D] hover:border-[#177373] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {isPro ? 'Edit Pro' : 'Beri Pro'}
                      </button>
                      {u.subscription.id && (u.subscription.plan === 'pro' || u.subscription.status !== 'active') && (
                        <button
                          type="button"
                          onClick={() => {
                            setRevokeTarget(u);
                            setRevokeReason('');
                          }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#B43D36]/40 px-3 text-xs font-bold text-[#B43D36] hover:bg-[#B43D36]/10 dark:text-[#F48A84]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Cabut / Hapus
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: MIDTRANS PAYMENTS */}
      {tab === 'payments' && (
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 space-y-4 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                Riwayat Transaksi Midtrans ({overview?.payments.length ?? 0})
              </h2>
              <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                Mode: <strong className="uppercase">{midStatus?.mode || 'sandbox'}</strong> · Kunci API:{' '}
                <strong>{midStatus?.configured ? 'Terdeteksi' : 'Belum terpasang'}</strong> · Status:{' '}
                <strong>{midStatus?.enabled ? 'Aktif' : 'Nonaktif'}</strong>
              </p>
            </div>
          </div>

          {!overview || overview.payments.length === 0 ? (
            <p className="py-10 text-center text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Belum ada transaksi pembayaran Midtrans yang tercatat.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#EFE5D5] bg-white dark:border-[#3A322A] dark:bg-[#1E1A16]">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-[#EFE5D5] bg-[#FBF3E4]/70 text-[#4A4036] dark:border-[#342E28] dark:bg-[#2A2520] dark:text-[#D4C9BC]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Order ID</th>
                    <th className="px-4 py-3 font-bold">Pengguna</th>
                    <th className="px-4 py-3 font-bold">Paket</th>
                    <th className="px-4 py-3 font-bold">Nominal</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">Waktu</th>
                    <th className="px-4 py-3 font-bold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E6D6] dark:divide-[#342E28]">
                  {overview.payments.map((p) => {
                    const badge = PAYMENT_BADGE[p.status] || PAYMENT_BADGE.failure;
                    return (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                          {p.orderId}
                        </td>
                        <td className="px-4 py-3 text-[#4A4036] dark:text-[#D4C9BC]">
                          {p.userEmail}
                        </td>
                        <td className="px-4 py-3 text-[#4A4036] dark:text-[#D4C9BC]">
                          {p.plan === 'pro_yearly' ? 'Pro Tahunan' : 'Pro Bulanan'}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                          {formatMoney(p.grossAmount)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#5E5247] dark:text-[#C7BCAE]">
                          {formatWib(p.paidAt || p.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {p.status === 'pending' && (
                              <button
                                type="button"
                                disabled={busyId === p.orderId}
                                onClick={() =>
                                  runManage(
                                    { action: 'payment.sync', orderId: p.orderId },
                                    `Status order ${p.orderId} diperbarui dari Midtrans.`
                                  )
                                }
                                className="rounded-lg bg-[#177373] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#125C5C] disabled:opacity-55"
                              >
                                Sinkron
                              </button>
                            )}
                            {p.status !== 'settlement' && (
                              <button
                                type="button"
                                onClick={() => setDeletePayTarget(p)}
                                aria-label={`Hapus order ${p.orderId}`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#B43D36]/35 text-[#B43D36] hover:bg-[#B43D36]/10 dark:text-[#F48A84]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: AUDIT LOGS */}
      {tab === 'logs' && (
        <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 space-y-4 dark:border-[#3A322A] dark:bg-[#2A2520]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
              Audit Log Sistem ({filteredLogs.length})
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'admin', label: 'Admin' },
                  { id: 'payment', label: 'Pembayaran & Pro' },
                  { id: 'transaction', label: 'Transaksi' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogFilter(f.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    logFilter === f.id
                      ? 'bg-[#177373] text-white'
                      : 'border border-[#DFD2BE] bg-white text-[#4A4036] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#D4C9BC]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5E5247] dark:text-[#C7BCAE]" />
            <input
              type="search"
              placeholder="Cari aksi, email aktor, entity, atau detail..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white pr-4 pl-10 text-xs font-medium text-[#2A231D] placeholder:text-[#66594C] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6] dark:placeholder:text-[#ABA093]"
            />
          </div>

          {filteredLogs.length === 0 ? (
            <p className="py-10 text-center text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
              Belum ada catatan audit log yang sesuai.
            </p>
          ) : (
            <div className="divide-y divide-[#F0E6D6] rounded-2xl border border-[#EFE5D5] bg-white dark:divide-[#342E28] dark:border-[#3A322A] dark:bg-[#1E1A16]">
              {filteredLogs.map((log) => (
                <div key={log.id} className="space-y-1 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#C7EAF0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#115959] dark:bg-[#1B4249] dark:text-[#8BE8E8]">
                        {log.action}
                      </span>
                      <span className="font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
                        {log.actorEmail}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#5E5247] dark:text-[#C7BCAE]">
                      {formatWib(log.createdAt)} WIB
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5E5247] dark:text-[#C7BCAE]">
                    Entity: <strong>{log.entity}</strong>
                    {log.entityId ? ` · ID: ${log.entityId}` : ''}
                  </p>
                  {log.details !== null && log.details !== undefined && (
                    <pre className="overflow-x-auto rounded-lg bg-[#FBF3E4] p-2 font-mono text-[11px] text-[#3A322B] dark:bg-[#2A2520] dark:text-[#D4C9BC]">
                      {JSON.stringify(log.details, null, 2)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: SETTINGS & LEGACY REQUESTS */}
      {tab === 'settings' && (
        <div className="space-y-5">
          <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
            <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
              Konfigurasi Harga, Kuota AI & Midtrans
            </h2>
            <div className="mt-3 space-y-2 rounded-2xl border border-[#177373]/25 bg-[#E6F4F6] p-4 text-xs text-[#143D3F] dark:bg-[#192C30] dark:text-[#B9E2E2]">
              <p className="font-bold">Diagnostik Midtrans Server</p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <p>
                  <code className="font-mono">MIDTRANS_SERVER_KEY</code>:{' '}
                  <strong>{midStatus?.hasServerKey ? 'Terdeteksi' : 'Belum terpasang'}</strong>
                </p>
                <p>
                  <code className="font-mono">NEXT_PUBLIC_MIDTRANS_CLIENT_KEY</code>:{' '}
                  <strong>{midStatus?.hasClientKey ? 'Terdeteksi' : 'Belum terpasang'}</strong>
                </p>
                <p>
                  Mode Server: <strong className="uppercase">{midStatus?.mode || 'sandbox'}</strong>
                </p>
                <p>
                  Toggle Admin: <strong>{serverMidtransEnabled ? 'Aktif' : 'Nonaktif'}</strong>
                </p>
              </div>
              <p className="pt-1">
                Status Akhir Checkout:{' '}
                <strong>
                  {serverMidtransEnabled && midStatus?.configured
                    ? `Siap Digunakan (${midStatus.mode === 'production' ? 'Production' : 'Sandbox'})`
                    : 'Belum Aktif'}
                </strong>
              </p>
              {midStatus?.envDisabled && !serverMidtransEnabled && (
                <p className="rounded-lg bg-[#D4AF49]/25 px-2.5 py-1.5 font-semibold text-[#5A3F00] dark:text-[#FFE9A8]">
                  Catatan: env <code>MIDTRANS_ENABLED=false</code> terdeteksi sebagai bawaan server. Klik tombol <strong>Aktifkan Midtrans</strong> di bawah untuk mengaktifkannya langsung dari database.
                </p>
              )}
              {midStatus?.envDisabled && serverMidtransEnabled && (
                <p className="rounded-lg bg-[#177373]/15 px-2.5 py-1.5 font-medium text-[#115959] dark:text-[#8BE8E8]">
                  Info: env <code>MIDTRANS_ENABLED=false</code> masih terpasang, namun checkout tetap aktif karena{' '}
                  {midStatus.mode === 'sandbox' ? 'mode Sandbox / toggle Admin Panel' : 'toggle Admin Panel'} diprioritaskan.
                </p>
              )}
              {midStatus?.keyModeMismatch && (
                <p className="rounded-lg bg-[#D4AF49]/25 px-2.5 py-1.5 font-semibold text-[#5A3F00] dark:text-[#FFE9A8]">
                  Peringatan: Prefix API key (<code>SB-</code> / non-<code>SB-</code>) tidak cocok dengan mode{' '}
                  <strong className="uppercase">{midStatus.mode}</strong>. Periksa <code>MIDTRANS_IS_PRODUCTION</code>.
                </p>
              )}
            </div>

            {/* Instant Midtrans Toggle */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EDE1CE] bg-white p-4 dark:border-[#3E362E] dark:bg-[#1E1A16]">
              <div>
                <p className="text-xs font-bold text-[#2A231D] dark:text-[#F3E9D8]">
                  Pembayaran Online Midtrans Snap Embedded
                </p>
                <p className="mt-0.5 text-[11px] text-[#5E5247] dark:text-[#D2C5B6]">
                  Perubahan status langsung disimpan ke database tanpa perlu menekan tombol Simpan di bawah.
                </p>
              </div>
              <button
                type="button"
                disabled={savingMidtrans}
                onClick={async () => {
                  const next = !serverMidtransEnabled;
                  setSavingMidtrans(true);
                  try {
                    await updateAppSettings({ midtrans_enabled: next });
                    await loadOverview();
                    showToast(
                      next
                        ? 'Pembayaran Midtrans diaktifkan.'
                        : 'Pembayaran Midtrans dinonaktifkan.'
                    );
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Gagal mengubah status Midtrans.',
                      'error'
                    );
                  } finally {
                    setSavingMidtrans(false);
                  }
                }}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold text-white transition-colors disabled:opacity-55 ${
                  serverMidtransEnabled
                    ? 'bg-[#B43D36] hover:bg-[#94312B]'
                    : 'bg-[#177373] hover:bg-[#125C5C]'
                }`}
              >
                {savingMidtrans && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {serverMidtransEnabled ? 'Nonaktifkan Midtrans' : 'Aktifkan Midtrans'}
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const normalizedWa = normalizeWhatsappNumber(waNumber);
                const parsedMonthly = Math.max(1000, Math.round(Number(monthlyPrice) || 14900));
                const parsedYearly = Math.max(1000, Math.round(Number(yearlyPrice) || 149000));
                const parsedFreeLimit = Math.min(100, Math.max(1, Math.round(Number(freeLimit) || 5)));
                setSavingSettings(true);
                try {
                  await updateAppSettings({
                    plan_prices: {
                      pro_monthly: parsedMonthly,
                      pro_yearly: parsedYearly,
                    },
                    admin_whatsapp: normalizedWa,
                    free_ai_daily_limit: parsedFreeLimit,
                    midtrans_enabled: serverMidtransEnabled,
                  });
                  setEditedMonthlyPrice(null);
                  setEditedYearlyPrice(null);
                  setEditedWaNumber(null);
                  setEditedFreeLimit(null);
                  await loadOverview();
                } catch (err) {
                  showToast(
                    err instanceof Error ? err.message : 'Gagal menyimpan pengaturan aplikasi.',
                    'error'
                  );
                } finally {
                  setSavingSettings(false);
                }
              }}
              className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
                  Harga Pro Bulanan (Rp)
                </label>
                <input
                  type="number"
                  value={monthlyPrice}
                  onChange={(e) => setEditedMonthlyPrice(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
                  Harga Pro Tahunan (Rp)
                </label>
                <input
                  type="number"
                  value={yearlyPrice}
                  onChange={(e) => setEditedYearlyPrice(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
                  Nomor WhatsApp Admin
                </label>
                <input
                  type="text"
                  value={waNumber}
                  onChange={(e) => setEditedWaNumber(e.target.value)}
                  placeholder="085179564114 atau 6285179564114"
                  className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
                />
                <p className="mt-1 text-[11px] text-[#5E5247] dark:text-[#D2C5B6]">
                  Format tersimpan: <span className="font-mono font-semibold">{normalizedPreview}</span> (tampilan: {formattedPreview})
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5E5247] dark:text-[#D2C5B6]">
                  Batas AI Harian (Free)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={freeLimit}
                  onChange={(e) => setEditedFreeLimit(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 font-mono text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F3E9D8]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#177373] px-5 text-xs font-bold text-white hover:bg-[#125C5C] disabled:opacity-55"
                >
                  {savingSettings && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simpan Pengaturan Aplikasi
                </button>
              </div>
            </form>
          </section>

          {overview && overview.subscriptionRequests.length > 0 && (
            <section className="rounded-3xl border border-[#EDE1CE] bg-[#FFFAF0] p-5 dark:border-[#3A322A] dark:bg-[#2A2520]">
              <h2 className="font-display text-base font-bold text-[#2A231D] dark:text-[#F3E9D8]">
                Riwayat Permintaan Lama (Manual WA)
              </h2>
              <div className="mt-4 space-y-2.5">
                {overview.subscriptionRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EFE5D5] bg-white p-4 dark:border-[#3A322A] dark:bg-[#221E1A]"
                  >
                    <div>
                      <p className="font-mono text-xs font-bold text-[#146E6E] dark:text-[#63D6D6]">
                        {req.code} · {req.plan === 'pro_yearly' ? 'Pro Tahunan' : 'Pro Bulanan'} · {req.status.toUpperCase()}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#2A231D] dark:text-[#F3E9D8]">
                        {req.userEmail}
                      </p>
                      <p className="text-xs text-[#5E5247] dark:text-[#D2C5B6]">
                        {formatMoney(req.priceQuoted)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {req.status !== 'activated' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await activateSubscriptionRequest(req.id, `WA-${req.code}`);
                            await loadOverview();
                          }}
                          className="flex h-9 items-center gap-1 rounded-xl bg-[#237A4B] px-3 text-xs font-bold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Aktifkan
                        </button>
                      )}
                      {req.status === 'requested' && (
                        <button
                          type="button"
                          onClick={() =>
                            runManage({ action: 'request.reject', requestId: req.id }, 'Permintaan ditolak.')
                          }
                          className="h-9 rounded-xl border border-[#DFD2BE] px-3 text-xs font-bold text-[#4A4036] dark:border-[#3E362E] dark:text-[#D4C9BC]"
                        >
                          Tolak
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          runManage({ action: 'request.delete', requestId: req.id }, 'Permintaan dihapus.')
                        }
                        aria-label={`Hapus permintaan ${req.code}`}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#B43D36]/35 text-[#B43D36] dark:text-[#F48A84]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* EDIT PRO MODAL */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit status langganan pengguna"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 shadow-2xl dark:border-[#3E362E] dark:bg-[#2A2520]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
                  Edit Langganan: {editingUser.displayName}
                </h3>
                <p className="text-xs text-[#5E5247] dark:text-[#C7BCAE]">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Tutup modal edit"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5E5247] hover:bg-[#F3E9D8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[#4A4036] dark:text-[#D4C9BC]">Paket</label>
                  <select
                    value={editPlan}
                    onChange={(e) => setEditPlan(e.target.value as 'free' | 'pro')}
                    className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                  >
                    <option value="pro">Pro</option>
                    <option value="free">Free</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#4A4036] dark:text-[#D4C9BC]">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as 'active' | 'expired' | 'cancelled')}
                    className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                  >
                    <option value="active">Aktif</option>
                    <option value="expired">Expired</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              {editPlan === 'pro' && (
                <>
                  <div>
                    <label className="mb-1 block font-semibold text-[#4A4036] dark:text-[#D4C9BC]">Periode</label>
                    <select
                      value={editBilling}
                      onChange={(e) => setEditBilling(e.target.value as 'monthly' | 'yearly')}
                      className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                    >
                      <option value="monthly">Bulanan</option>
                      <option value="yearly">Tahunan</option>
                    </select>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="font-semibold text-[#4A4036] dark:text-[#D4C9BC]">Berlaku Sampai</label>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditEndsAt(addMonthsToDateInput(editingUser.subscription.endsAt, 1))}
                          className="rounded-md bg-[#C7EAF0] px-2 py-0.5 text-[10px] font-bold text-[#115959]"
                        >
                          +1 Bulan
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditEndsAt(addMonthsToDateInput(editingUser.subscription.endsAt, 12))}
                          className="rounded-md bg-[#C7EAF0] px-2 py-0.5 text-[10px] font-bold text-[#115959]"
                        >
                          +12 Bulan
                        </button>
                      </div>
                    </div>
                    <input
                      type="date"
                      value={editEndsAt}
                      onChange={(e) => setEditEndsAt(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                  Referensi / Catatan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Mis. GRANT-TESTER atau Order ID"
                  value={editRef}
                  onChange={(e) => setEditRef(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === editingUser.id}
                onClick={async () => {
                  const ok = await runManage(
                    {
                      action: 'subscription.update',
                      userId: editingUser.id,
                      plan: editPlan,
                      billingPeriod: editPlan === 'pro' ? editBilling : null,
                      status: editStatus,
                      endsAt: editPlan === 'pro' && editEndsAt ? `${editEndsAt}T23:59:59+07:00` : null,
                      paymentRef: editRef.trim() || null,
                    },
                    `Langganan ${editingUser.email} berhasil diperbarui.`
                  );
                  if (ok) setEditingUser(null);
                }}
                className="h-10 rounded-xl bg-[#177373] px-4 text-xs font-bold text-white hover:bg-[#125C5C] disabled:opacity-55"
              >
                Simpan Perubahan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REVOKE PRO CONFIRMATION MODAL */}
      {revokeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cabut status Pro pengguna"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 shadow-2xl dark:border-[#3E362E] dark:bg-[#2A2520]">
            <h3 className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
              Cabut atau Hapus Langganan Pro?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
              Pilih tindakan untuk langganan milik <strong>{revokeTarget.email}</strong>. Data
              keuangan pribadi maupun bisnis pengguna tidak akan dihapus.
            </p>
            <input
              type="text"
              placeholder="Alasan (opsional)"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              className="mt-3 h-10 w-full rounded-xl border border-[#DFD2BE] bg-white px-3 text-xs text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
            />
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === revokeTarget.id}
                onClick={async () => {
                  const ok = await runManage(
                    {
                      action: 'subscription.revoke_pro',
                      userId: revokeTarget.id,
                      reason: revokeReason.trim() || undefined,
                    },
                    `Status Pro ${revokeTarget.email} telah dicabut.`
                  );
                  if (ok) setRevokeTarget(null);
                }}
                className="h-10 rounded-xl bg-[#D48A1D] px-4 text-xs font-bold text-white hover:bg-[#B87414] disabled:opacity-55"
              >
                Cabut Pro (Tandai Dicabut)
              </button>
              <button
                type="button"
                disabled={busyId === revokeTarget.id}
                onClick={async () => {
                  const ok = await runManage(
                    {
                      action: 'subscription.delete',
                      userId: revokeTarget.id,
                      reason: revokeReason.trim() || undefined,
                    },
                    `Langganan ${revokeTarget.email} dihapus & direset ke Free.`
                  );
                  if (ok) setRevokeTarget(null);
                }}
                className="h-10 rounded-xl bg-[#B43D36] px-4 text-xs font-bold text-white hover:bg-[#94312B] disabled:opacity-55"
              >
                Hapus Langganan (Reset Free)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE PAYMENT CONFIRMATION MODAL */}
      {deletePayTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hapus catatan pembayaran"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DFD2BE] bg-[#FFFAF0] p-6 shadow-2xl dark:border-[#3E362E] dark:bg-[#2A2520]">
            <h3 className="font-display text-lg font-extrabold text-[#2A231D] dark:text-[#F5EFE6]">
              Hapus Catatan Pembayaran?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4A4036] dark:text-[#D4C9BC]">
              Order <strong className="font-mono">{deletePayTarget.orderId}</strong> ({deletePayTarget.status.toUpperCase()}) sebesar{' '}
              <strong className="font-mono">{formatMoney(deletePayTarget.grossAmount)}</strong> akan dihapus dari daftar.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletePayTarget(null)}
                className="h-10 rounded-xl border border-[#DFD2BE] bg-white px-4 text-xs font-bold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === deletePayTarget.id}
                onClick={async () => {
                  const ok = await runManage(
                    { action: 'payment.delete', paymentId: deletePayTarget.id },
                    `Order ${deletePayTarget.orderId} dihapus.`
                  );
                  if (ok) setDeletePayTarget(null);
                }}
                className="h-10 rounded-xl bg-[#B43D36] px-4 text-xs font-bold text-white hover:bg-[#94312B] disabled:opacity-55"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
