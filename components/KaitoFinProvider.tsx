'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  authFetch,
  clearServerSessionCookie,
  logOut,
  signInWithGoogle,
  syncServerSessionCookie,
} from '@/src/lib/firebase';
import {
  createEmptyCloudState,
  getTodayJakarta,
  STARTER_CATEGORY_TEMPLATES,
} from '@/lib/seed-data';
import {
  calculateAccountBalances,
  canWithdrawFromAccount,
  centsToDecimal,
  parseMoneyToCents,
} from '@/lib/finance';
import type {
  Account,
  Budget,
  Category,
  Customer,
  FinancialGoal,
  Investment,
  Invoice,
  KaitoFinState,
  Liability,
  OtherAsset,
  PeriodPreset,
  Product,
  RecurringRule,
  SubscriptionRequestItem,
  Transaction,
  TransactionTemplate,
  WorkspaceType,
} from '@/lib/types';

export type AppView =
  | 'home'
  | 'assets'
  | 'reports'
  | 'settings'
  | 'budgets'
  | 'recurring'
  | 'investments'
  | 'goals'
  | 'reimburse'
  | 'bookmarks'
  | 'categories'
  | 'business-dashboard'
  | 'business-transactions'
  | 'business-invoices'
  | 'business-reports'
  | 'business-customers'
  | 'business-products'
  | 'admin';

export interface QuickRecordPreset {
  mode?: 'manual' | 'scan' | 'nl';
  type?: Transaction['type'];
  amount?: string;
  categoryId?: string | null;
  accountId?: string | null;
  toAccountId?: string | null;
  liabilityId?: string | null;
  description?: string;
  occurredOn?: string;
  editTransaction?: Transaction | null;
}

interface ToastMessage {
  id: number;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface KaitoFinContextValue {
  state: KaitoFinState;
  authUser: User | null;
  authLoading: boolean;
  cloudReady: boolean;
  syncing: boolean;
  activeView: AppView;
  setActiveView: (v: AppView) => void;
  periodPreset: PeriodPreset;
  setPeriodPreset: (p: PeriodPreset) => void;
  activeWorkspaceType: WorkspaceType;
  isProActive: boolean;
  recordSheetOpen: boolean;
  recordPreset: QuickRecordPreset | null;
  openRecordSheet: (preset?: QuickRecordPreset) => void;
  closeRecordSheet: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  switchWorkspace: (type: WorkspaceType) => void;
  handleGoogleSignIn: () => Promise<void>;
  handleSignOut: () => Promise<void>;
  refreshCloudState: () => Promise<void>;
  updateProfileSettings: (patch: Partial<KaitoFinState['profile']> & { completeOnboarding?: boolean }) => Promise<void>;
  addTransaction: (input: Omit<Transaction, 'id' | 'workspaceId' | 'occurredAt' | 'deletedAt'>) => Promise<{ ok: boolean; error?: string }>;
  updateTransaction: (
    txId: string,
    input: Omit<Transaction, 'id' | 'workspaceId' | 'occurredAt' | 'deletedAt'>
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteTransaction: (txId: string) => Promise<void>;
  addAccount: (input: Omit<Account, 'id' | 'workspaceId' | 'isActive' | 'sortOrder'>) => Promise<void>;
  updateAccount: (
    id: string,
    input: Pick<Account, 'name' | 'kind' | 'openingBalance' | 'allowNegative' | 'color' | 'icon' | 'description'>
  ) => Promise<void>;
  archiveAccount: (id: string) => Promise<{ ok: boolean; error?: string }>;
  deleteAccount: (id: string) => Promise<{ ok: boolean; error?: string }>;
  addOtherAsset: (input: Omit<OtherAsset, 'id' | 'workspaceId'>) => Promise<void>;
  updateOtherAsset: (id: string, input: Omit<OtherAsset, 'id' | 'workspaceId'>) => Promise<void>;
  deleteOtherAsset: (id: string) => Promise<void>;
  addCategory: (input: Omit<Category, 'id' | 'workspaceId' | 'sortOrder'>) => Promise<Category | null>;
  updateCategory: (
    id: string,
    input: Pick<Category, 'name' | 'kind' | 'color' | 'icon' | 'description'>
  ) => Promise<void>;
  archiveCategory: (id: string) => Promise<void>;
  unarchiveCategory: (id: string) => Promise<void>;
  deleteCategory: (id: string) => Promise<{ ok: boolean; error?: string; inUse?: boolean }>;
  seedStarterCategories: () => Promise<void>;
  addBudget: (input: Omit<Budget, 'id' | 'workspaceId'>) => Promise<void>;
  addRecurring: (input: Omit<RecurringRule, 'id' | 'workspaceId' | 'isActive'>) => Promise<void>;
  confirmRecurring: (ruleId: string, skipOnly?: boolean) => Promise<void>;
  addLiability: (input: Omit<Liability, 'id' | 'workspaceId' | 'closedAt'>) => Promise<void>;
  updateLiability: (id: string, input: Omit<Liability, 'id' | 'workspaceId' | 'closedAt'>) => Promise<void>;
  deleteLiability: (id: string) => Promise<void>;
  addInvestment: (input: Omit<Investment, 'id' | 'workspaceId' | 'history'>) => Promise<void>;
  updateInvestment: (id: string, input: Omit<Investment, 'id' | 'workspaceId' | 'history'>) => Promise<void>;
  updateInvestmentValue: (id: string, newValue: string) => Promise<void>;
  deleteInvestment: (id: string) => Promise<void>;
  addGoal: (input: Omit<FinancialGoal, 'id' | 'workspaceId' | 'achievedAt'>) => Promise<void>;
  addGoalProgress: (id: string, addAmount: string) => Promise<void>;
  addTemplate: (input: Omit<TransactionTemplate, 'id' | 'workspaceId'>) => Promise<void>;
  settleReimbursement: (txId: string, accountId: string) => Promise<void>;
  createUpgradeRequest: (plan: 'pro_monthly' | 'pro_yearly', note?: string) => Promise<SubscriptionRequestItem>;
  activateSubscriptionRequest: (requestId: string, paymentRef?: string) => Promise<void>;
  updateAppSettings: (patch: Partial<KaitoFinState['appSettings']>) => Promise<void>;
  addBusinessCustomer: (input: Omit<Customer, 'id' | 'workspaceId'>) => Promise<void>;
  addBusinessProduct: (input: Omit<Product, 'id' | 'workspaceId' | 'isActive'>) => Promise<void>;
  addBusinessInvoice: (input: Omit<Invoice, 'id' | 'workspaceId' | 'status' | 'paidTransactionId'>) => Promise<void>;
  markInvoicePaid: (invoiceId: string, accountId: string) => Promise<void>;
  incrementLocalAiQuota: () => void;
}

const KaitoFinContext = createContext<KaitoFinContextValue | null>(null);

const VIEW_TO_PATH: Partial<Record<AppView, string>> = {
  home: '/dashboard',
  assets: '/assets',
  categories: '/categories',
  investments: '/investments',
  settings: '/settings',
  'business-dashboard': '/business',
  admin: '/admin',
};

export function KaitoFinProvider({
  children,
  initialView = 'home',
}: {
  children: React.ReactNode;
  initialView?: AppView;
}) {
  const router = useRouter();
  const [state, setState] = useState<KaitoFinState>(() => createEmptyCloudState());
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cloudReady, setCloudReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [activeView, setActiveViewState] = useState<AppView>(initialView);
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('month');
  const [recordSheetOpen, setRecordSheetOpen] = useState(false);
  const [recordPreset, setRecordPreset] = useState<QuickRecordPreset | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState<number | null>(null);

  const setActiveView = useCallback((view: AppView) => {
    setActiveViewState(view);
    const targetPath = VIEW_TO_PATH[view];
    if (
      targetPath &&
      typeof window !== 'undefined' &&
      window.location.pathname !== targetPath &&
      !(view === 'home' && window.location.pathname === '/transactions')
    ) {
      window.history.replaceState(null, '', targetPath);
    }
  }, []);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = Date.now();
    setToast({ id, tone, text });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3800);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    if (state.profile.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [state.profile.darkMode]);

  const loadCloudState = useCallback(
    async (userOverride?: User | null) => {
      const targetUser = userOverride ?? auth.currentUser;
      if (!targetUser) {
        setState(createEmptyCloudState());
        setCloudReady(false);
        return;
      }

      setSyncing(true);
      setCurrentTimeMs(Date.now());
      try {
        const res = await authFetch('/api/v1/bootstrap', {}, targetUser);
        if (res.status === 401) {
          // Persistent 401 even after forced token refresh -> sign out cleanly so no stale session lingers
          await logOut();
          await clearServerSessionCookie();
          setState(createEmptyCloudState());
          setCloudReady(false);
          setAuthUser(null);
          showToast('Sesi login telah berakhir. Silakan masuk kembali dengan Google.', 'info');
          router.replace('/login');
          return;
        }
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson?.error?.message || 'Gagal memuat data akun.');
        }
        const json = (await res.json()) as { data: KaitoFinState };
        setState((prev) => {
          const keepWorkspace = json.data.workspaces.some((w) => w.id === prev.activeWorkspaceId);
          const bizWs =
            initialView === 'business-dashboard'
              ? json.data.workspaces.find((w) => w.type === 'business')
              : undefined;
          return {
            ...json.data,
            activeWorkspaceId: bizWs
              ? bizWs.id
              : keepWorkspace
                ? prev.activeWorkspaceId
                : json.data.activeWorkspaceId,
          };
        });
        setCloudReady(true);
      } catch (error) {
        console.error('Failed to load cloud state:', error);
        showToast(
          error instanceof Error ? error.message : 'Gagal memuat data dari server. Coba muat ulang.',
          'error'
        );
      } finally {
        setSyncing(false);
      }
    },
    [initialView, router, showToast]
  );

  // Subscribe to Firebase Auth state — never request /api/v1/bootstrap until auth session is settled
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setAuthUser(user);
      if (user) {
        await syncServerSessionCookie(user).catch(() => false);
        await loadCloudState(user);
      } else {
        setState(createEmptyCloudState());
        setCloudReady(false);
        setActiveViewState(initialView);
      }
      if (active) {
        setAuthLoading(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [initialView, loadCloudState]);

  const activeWorkspace = useMemo(
    () => state.workspaces.find((w) => w.id === state.activeWorkspaceId) || state.workspaces[0],
    [state.workspaces, state.activeWorkspaceId]
  );
  const activeWorkspaceType: WorkspaceType = activeWorkspace?.type || 'personal';

  const isProActive = useMemo(() => {
    if (state.subscription.plan !== 'pro' || state.subscription.status !== 'active') return false;
    if (
      state.subscription.endsAt &&
      currentTimeMs !== null &&
      new Date(state.subscription.endsAt).getTime() < currentTimeMs
    ) {
      return false;
    }
    return true;
  }, [state.subscription, currentTimeMs]);

  const openRecordSheet = useCallback((preset?: QuickRecordPreset) => {
    setRecordPreset(preset ?? { mode: 'manual', type: 'expense' });
    setRecordSheetOpen(true);
  }, []);

  const closeRecordSheet = useCallback(() => {
    setRecordSheetOpen(false);
    setRecordPreset(null);
  }, []);

  const switchWorkspace = useCallback(
    (type: WorkspaceType) => {
      if (type === 'personal') {
        const personalWs = state.workspaces.find((w) => w.type === 'personal');
        if (personalWs) {
          setState((prev) => ({ ...prev, activeWorkspaceId: personalWs.id }));
        }
        setActiveView('home');
      } else {
        const bizWs = state.workspaces.find((w) => w.type === 'business');
        if (bizWs && isProActive) {
          setState((prev) => ({ ...prev, activeWorkspaceId: bizWs.id }));
        }
        setActiveView('business-dashboard');
      }
    },
    [state.workspaces, isProActive, setActiveView]
  );

  const handleGoogleSignIn = useCallback(async () => {
    try {
      const cred = await signInWithGoogle();
      await syncServerSessionCookie(cred.user);
      showToast('Berhasil masuk dengan akun Google.');
    } catch (error) {
      console.error('Google Sign-in error:', error);
      showToast('Login Google dibatalkan atau gagal.', 'error');
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await logOut();
      await clearServerSessionCookie();
      setState(createEmptyCloudState());
      setCloudReady(false);
      setActiveViewState('home');
      showToast('Berhasil keluar dari akun.', 'info');
      router.replace('/login');
      router.refresh();
    } catch (error) {
      console.error('Sign out error:', error);
      showToast('Gagal keluar dari akun.', 'error');
    }
  }, [router, showToast]);

  const syncCloud = useCallback(
    async (action: string, payload: Record<string, unknown>, workspaceId?: string) => {
      const res = await authFetch('/api/v1/sync', {
        method: 'POST',
        body: JSON.stringify({ action, workspaceId, payload }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Gagal sinkronisasi data ke server.');
      }
      return json;
    },
    []
  );

  const updateProfileSettings = useCallback(
    async (patch: Partial<KaitoFinState['profile']> & { completeOnboarding?: boolean }) => {
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          ...patch,
          onboardedAt: patch.completeOnboarding ? new Date().toISOString() : prev.profile.onboardedAt,
        },
      }));
      try {
        await syncCloud('profile.update', patch as Record<string, unknown>);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
      }
    },
    [syncCloud, showToast]
  );

  const addTransaction = useCallback(
    async (input: Omit<Transaction, 'id' | 'workspaceId' | 'occurredAt' | 'deletedAt'>) => {
      const wsId = state.activeWorkspaceId;
      const wsAccounts = state.accounts.filter((a) => a.workspaceId === wsId && a.isActive);
      const wsTxs = state.transactions.filter((t) => t.workspaceId === wsId);
      const sourceAcc = wsAccounts.find((a) => a.id === input.accountId);
      if (!sourceAcc) return { ok: false, error: 'Rekening sumber belum dipilih atau tidak ditemukan.' };

      const amountCents = parseMoneyToCents(input.amount);
      if (amountCents <= 0) return { ok: false, error: 'Nominal harus lebih dari 0.' };

      if (input.type === 'transfer') {
        if (!input.toAccountId || input.toAccountId === input.accountId) {
          return { ok: false, error: 'Pilih rekening tujuan yang berbeda dari rekening sumber.' };
        }
      }

      if (
        input.type === 'expense' ||
        input.type === 'transfer' ||
        input.type === 'investment' ||
        input.type === 'owner_withdrawal'
      ) {
        const balances = calculateAccountBalances(wsAccounts, wsTxs);
        const check = canWithdrawFromAccount(sourceAcc, balances[sourceAcc.id] ?? 0, amountCents);
        if (!check.allowed) {
          return { ok: false, error: check.reason };
        }
      }

      const idempotencyKey =
        input.idempotencyKey || `idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      try {
        const res = await authFetch('/api/v1/transactions', {
          method: 'POST',
          body: JSON.stringify({
            workspaceId: wsId,
            ...input,
            idempotencyKey,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error?.message || 'Gagal menyimpan transaksi.' };
        }
        await loadCloudState();
        showToast(input.type === 'transfer' ? 'Transfer antar rekening berhasil.' : 'Transaksi berhasil disimpan.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Gagal menyimpan transaksi.' };
      }
    },
    [state.activeWorkspaceId, state.accounts, state.transactions, loadCloudState, showToast]
  );

  const updateTransaction = useCallback(
    async (
      txId: string,
      input: Omit<Transaction, 'id' | 'workspaceId' | 'occurredAt' | 'deletedAt'>
    ) => {
      const wsId = state.activeWorkspaceId;
      const amountCents = parseMoneyToCents(input.amount);
      if (amountCents <= 0) return { ok: false, error: 'Nominal harus lebih dari 0.' };
      if (input.type === 'transfer' && (!input.toAccountId || input.toAccountId === input.accountId)) {
        return { ok: false, error: 'Pilih rekening tujuan yang berbeda dari rekening sumber.' };
      }

      try {
        const res = await authFetch('/api/v1/transactions', {
          method: 'PATCH',
          body: JSON.stringify({
            id: txId,
            workspaceId: wsId,
            ...input,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error?.message || 'Gagal memperbarui transaksi.' };
        }
        await loadCloudState();
        showToast('Perubahan transaksi tersimpan & saldo diperbarui.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Gagal memperbarui transaksi.' };
      }
    },
    [state.activeWorkspaceId, loadCloudState, showToast]
  );

  const deleteTransaction = useCallback(
    async (txId: string) => {
      const wsId = state.activeWorkspaceId;
      try {
        const res = await authFetch(
          `/api/v1/transactions?id=${encodeURIComponent(txId)}&workspaceId=${encodeURIComponent(wsId)}`,
          { method: 'DELETE' }
        );
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json?.error?.message || 'Gagal menghapus transaksi.');
        }
        await loadCloudState();
        showToast('Transaksi dihapus & saldo diperbarui otomatis.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menghapus transaksi.', 'error');
      }
    },
    [state.activeWorkspaceId, loadCloudState, showToast]
  );

  const addAccount = useCallback(
    async (input: Omit<Account, 'id' | 'workspaceId' | 'isActive' | 'sortOrder'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('account.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Rekening "${input.name}" ditambahkan.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const updateAccount = useCallback(
    async (
      id: string,
      input: Pick<Account, 'name' | 'kind' | 'openingBalance' | 'allowNegative' | 'color' | 'icon' | 'description'>
    ) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('account.update', { id, ...input }, wsId);
      await loadCloudState();
      showToast(`Rekening "${input.name}" diperbarui.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const archiveAccount = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      const wsId = state.activeWorkspaceId;
      try {
        await syncCloud('account.archive', { id }, wsId);
        await loadCloudState();
        showToast('Rekening diarsipkan — riwayat transaksi tetap utuh.');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mengarsipkan rekening.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const deleteAccount = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      const wsId = state.activeWorkspaceId;
      try {
        await syncCloud('account.delete', { id }, wsId);
        await loadCloudState();
        showToast('Rekening berhasil dihapus.');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menghapus rekening.';
        showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addOtherAsset = useCallback(
    async (input: Omit<OtherAsset, 'id' | 'workspaceId'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('other_asset.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Aset "${input.name}" ditambahkan.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const updateOtherAsset = useCallback(
    async (id: string, input: Omit<OtherAsset, 'id' | 'workspaceId'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('other_asset.update', { id, ...input }, wsId);
      await loadCloudState();
      showToast(`Aset "${input.name}" diperbarui.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const deleteOtherAsset = useCallback(
    async (id: string) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('other_asset.delete', { id }, wsId);
      await loadCloudState();
      showToast('Aset berhasil dihapus.');
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addCategory = useCallback(
    async (input: Omit<Category, 'id' | 'workspaceId' | 'sortOrder'>): Promise<Category | null> => {
      const wsId = state.activeWorkspaceId;
      try {
        const res = await syncCloud('category.create', input as Record<string, unknown>, wsId);
        await loadCloudState();
        showToast(`Kategori "${input.name}" ditambahkan.`);
        return (res?.data as Category) || null;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menambah kategori.', 'error');
        return null;
      }
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const updateCategory = useCallback(
    async (
      id: string,
      input: Pick<Category, 'name' | 'kind' | 'color' | 'icon' | 'description'>
    ) => {
      const wsId = state.activeWorkspaceId;
      try {
        await syncCloud('category.update', { id, ...input }, wsId);
        await loadCloudState();
        showToast(`Kategori "${input.name}" diperbarui.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui kategori.', 'error');
      }
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const archiveCategory = useCallback(
    async (id: string) => {
      const wsId = state.activeWorkspaceId;
      try {
        await syncCloud('category.archive', { id }, wsId);
        await loadCloudState();
        showToast('Kategori diarsipkan. Transaksi lama tetap tampil.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengarsipkan kategori.', 'error');
      }
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const unarchiveCategory = useCallback(
    async (id: string) => {
      const wsId = state.activeWorkspaceId;
      try {
        await syncCloud('category.unarchive', { id }, wsId);
        await loadCloudState();
        showToast('Kategori dipulihkan.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memulihkan kategori.', 'error');
      }
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string; inUse?: boolean }> => {
      const wsId = state.activeWorkspaceId;
      try {
        await syncCloud('category.delete', { id }, wsId);
        await loadCloudState();
        showToast('Kategori dihapus.');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menghapus kategori.';
        const inUse = msg.toLowerCase().includes('dipakai');
        showToast(msg, 'error');
        return { ok: false, error: msg, inUse };
      }
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const seedStarterCategories = useCallback(async () => {
    const wsId = state.activeWorkspaceId;
    const existingNames = new Set(
      state.categories.filter((c) => c.workspaceId === wsId).map((c) => c.name.toLowerCase())
    );
    const toCreate = STARTER_CATEGORY_TEMPLATES.filter((t) => !existingNames.has(t.name.toLowerCase()));
    for (const tpl of toCreate) {
      await syncCloud('category.create', tpl as Record<string, unknown>, wsId);
    }
    await loadCloudState();
    showToast(`${toCreate.length} kategori standar berhasil ditambahkan.`);
  }, [state.activeWorkspaceId, state.categories, syncCloud, loadCloudState, showToast]);

  const addBudget = useCallback(
    async (input: Omit<Budget, 'id' | 'workspaceId'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('budget.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast('Anggaran kategori disimpan.');
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addRecurring = useCallback(
    async (input: Omit<RecurringRule, 'id' | 'workspaceId' | 'isActive'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('recurring.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Jadwal "${input.title}" ditambahkan.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const confirmRecurring = useCallback(
    async (ruleId: string, skipOnly = false) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud(skipOnly ? 'recurring.skip' : 'recurring.confirm', { ruleId }, wsId);
      await loadCloudState();
      showToast(skipOnly ? 'Jadwal dilewati ke periode berikutnya.' : 'Transaksi berulang berhasil dikonfirmasi.');
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addLiability = useCallback(
    async (input: Omit<Liability, 'id' | 'workspaceId' | 'closedAt'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('liability.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Kewajiban "${input.name}" dicatat.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const updateLiability = useCallback(
    async (id: string, input: Omit<Liability, 'id' | 'workspaceId' | 'closedAt'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('liability.update', { id, ...input }, wsId);
      await loadCloudState();
      showToast(`Kewajiban "${input.name}" diperbarui.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const deleteLiability = useCallback(
    async (id: string) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('liability.delete', { id }, wsId);
      await loadCloudState();
      showToast('Kewajiban dihapus.');
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addInvestment = useCallback(
    async (input: Omit<Investment, 'id' | 'workspaceId' | 'history'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('investment.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Investasi "${input.name}" ditambahkan.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const updateInvestment = useCallback(
    async (id: string, input: Omit<Investment, 'id' | 'workspaceId' | 'history'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('investment.update', { id, ...input }, wsId);
      await loadCloudState();
      showToast(`Investasi "${input.name}" diperbarui.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const updateInvestmentValue = useCallback(
    async (id: string, newValue: string) => {
      const wsId = state.activeWorkspaceId;
      const today = getTodayJakarta();
      await syncCloud('investment.update_value', { id, currentValue: newValue, updatedOn: today }, wsId);
      await loadCloudState();
      showToast('Nilai investasi terkini diperbarui.');
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const deleteInvestment = useCallback(
    async (id: string) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('investment.delete', { id }, wsId);
      await loadCloudState();
      showToast('Investasi dihapus.');
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addGoal = useCallback(
    async (input: Omit<FinancialGoal, 'id' | 'workspaceId' | 'achievedAt'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('goal.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Target "${input.name}" dibuat.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addGoalProgress = useCallback(
    async (id: string, addAmount: string) => {
      const deltaCents = parseMoneyToCents(addAmount);
      if (deltaCents <= 0) return;
      const wsId = state.activeWorkspaceId;
      const existing = state.goals.find((g) => g.id === id);
      if (!existing) return;
      const nextSaved = centsToDecimal(parseMoneyToCents(existing.savedAmount) + deltaCents);
      await syncCloud('goal.update_progress', { id, savedAmount: nextSaved }, wsId);
      await loadCloudState();
      showToast('Progres tabungan target diperbarui.');
    },
    [state.activeWorkspaceId, state.goals, syncCloud, loadCloudState, showToast]
  );

  const addTemplate = useCallback(
    async (input: Omit<TransactionTemplate, 'id' | 'workspaceId'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('template.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Bookmark "${input.name}" disimpan.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const settleReimbursement = useCallback(
    async (txId: string, accountId: string) => {
      const wsId = state.activeWorkspaceId;
      const today = getTodayJakarta();
      await syncCloud('reimburse.settle', { transactionId: txId, accountId, occurredOn: today }, wsId);
      await loadCloudState();
      showToast('Reimbursement ditandai lunas & pemasukan tercatat.');
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const createUpgradeRequest = useCallback(
    async (plan: 'pro_monthly' | 'pro_yearly', note?: string): Promise<SubscriptionRequestItem> => {
      const res = await syncCloud('subscription.request', { plan, note });
      await loadCloudState();
      showToast(`Permintaan upgrade dibuat (${res?.data?.code || ''}).`);
      return res?.data;
    },
    [syncCloud, loadCloudState, showToast]
  );

  const activateSubscriptionRequest = useCallback(
    async (requestId: string, paymentRef = 'WA-MANUAL') => {
      await syncCloud('admin.activate_subscription', { requestId, paymentRef });
      await loadCloudState();
      showToast('Langganan Pro berhasil diaktifkan.');
    },
    [syncCloud, loadCloudState, showToast]
  );

  const updateAppSettings = useCallback(
    async (patch: Partial<KaitoFinState['appSettings']>) => {
      await syncCloud('admin.update_settings', patch as Record<string, unknown>);
      await loadCloudState();
      showToast('Pengaturan aplikasi diperbarui.');
    },
    [syncCloud, loadCloudState, showToast]
  );

  const addBusinessCustomer = useCallback(
    async (input: Omit<Customer, 'id' | 'workspaceId'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('business.customer.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Pelanggan "${input.name}" ditambahkan.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addBusinessProduct = useCallback(
    async (input: Omit<Product, 'id' | 'workspaceId' | 'isActive'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('business.product.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Produk/Jasa "${input.name}" ditambahkan.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const addBusinessInvoice = useCallback(
    async (input: Omit<Invoice, 'id' | 'workspaceId' | 'status' | 'paidTransactionId'>) => {
      const wsId = state.activeWorkspaceId;
      await syncCloud('business.invoice.create', input as Record<string, unknown>, wsId);
      await loadCloudState();
      showToast(`Invoice ${input.number} dibuat.`);
    },
    [state.activeWorkspaceId, syncCloud, loadCloudState, showToast]
  );

  const markInvoicePaid = useCallback(
    async (invoiceId: string, accountId: string) => {
      const wsId = state.activeWorkspaceId;
      const today = getTodayJakarta();
      const salesCat = state.categories.find((c) => c.workspaceId === wsId && c.kind === 'income');
      await syncCloud(
        'business.invoice.mark_paid',
        { invoiceId, accountId, categoryId: salesCat?.id || null, occurredOn: today },
        wsId
      );
      await loadCloudState();
      showToast('Invoice ditandai lunas & pemasukan bisnis otomatis tercatat.');
    },
    [state.activeWorkspaceId, state.categories, syncCloud, loadCloudState, showToast]
  );

  const incrementLocalAiQuota = useCallback(() => {
    setState((prev) => ({
      ...prev,
      aiQuota: prev.aiQuota.unlimited
        ? prev.aiQuota
        : { ...prev.aiQuota, used: Math.min(prev.aiQuota.limit, prev.aiQuota.used + 1) },
    }));
  }, []);

  return (
    <KaitoFinContext.Provider
      value={{
        state,
        authUser,
        authLoading,
        cloudReady,
        syncing,
        activeView,
        setActiveView,
        periodPreset,
        setPeriodPreset,
        activeWorkspaceType,
        isProActive,
        recordSheetOpen,
        recordPreset,
        openRecordSheet,
        closeRecordSheet,
        toast,
        showToast,
        switchWorkspace,
        handleGoogleSignIn,
        handleSignOut,
        refreshCloudState: () => loadCloudState(),
        updateProfileSettings,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addAccount,
        updateAccount,
        archiveAccount,
        deleteAccount,
        addOtherAsset,
        updateOtherAsset,
        deleteOtherAsset,
        addCategory,
        updateCategory,
        archiveCategory,
        unarchiveCategory,
        deleteCategory,
        seedStarterCategories,
        addBudget,
        addRecurring,
        confirmRecurring,
        addLiability,
        updateLiability,
        deleteLiability,
        addInvestment,
        updateInvestment,
        updateInvestmentValue,
        deleteInvestment,
        addGoal,
        addGoalProgress,
        addTemplate,
        settleReimbursement,
        createUpgradeRequest,
        activateSubscriptionRequest,
        updateAppSettings,
        addBusinessCustomer,
        addBusinessProduct,
        addBusinessInvoice,
        markInvoicePaid,
        incrementLocalAiQuota,
      }}
    >
      {children}
    </KaitoFinContext.Provider>
  );
}

export function useKaitoFin() {
  const ctx = useContext(KaitoFinContext);
  if (!ctx) throw new Error('useKaitoFin must be used inside KaitoFinProvider');
  return ctx;
}
