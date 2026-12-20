import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from './index.ts';
import {
  accounts,
  appSettings,
  auditLogs,
  budgets,
  businessProfiles,
  categories,
  customers,
  financialGoals,
  investments,
  invoices,
  liabilities,
  otherAssets,
  products,
  profiles,
  recurringRules,
  subscriptionRequests,
  subscriptions,
  transactions,
  transactionTemplates,
  usageQuotas,
  workspaces,
} from './schema.ts';
import {
  advanceRecurringDate,
  calculateAccountBalances,
  canWithdrawFromAccount,
  parseMoneyToCents,
} from '../../lib/finance';
import { ADMIN_EMAIL_DEFAULT, ADMIN_WHATSAPP_DEFAULT, getTodayJakarta } from '../../lib/seed-data';
import { getMidtransDiagnostics, isMidtransConfigured, type MidtransDiagnostics } from '../lib/midtrans.ts';
import type { CategoryKind, KaitoFinState } from '../../lib/types';

export const DEFAULT_ADMIN_EMAIL = ADMIN_EMAIL_DEFAULT;

export const DEFAULT_PLAN_PRICES = {
  pro_monthly: 14900,
  pro_yearly: 149000,
} as const;

export function isEmailAdmin(
  email: string,
  envAdminEmails = process.env.ADMIN_EMAILS,
  emailVerified = true
): boolean {
  if (!emailVerified) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  const configured = (envAdminEmails || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (configured.length > 0) {
    return configured.includes(normalized);
  }

  return normalized === DEFAULT_ADMIN_EMAIL;
}

function parseSettingBoolean(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return null;
}

function parseSettingWhatsapp(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (raw && typeof raw === 'object' && 'number' in raw) {
    const num = String((raw as { number?: unknown }).number || '').trim();
    if (num) return num;
  }
  return ADMIN_WHATSAPP_DEFAULT;
}

function resolveMidtransEnabled(settingsMap: Record<string, unknown>): boolean {
  if (process.env.MIDTRANS_ENABLED === 'false') return false;
  if ('midtrans_enabled' in settingsMap) {
    const parsed = parseSettingBoolean(settingsMap['midtrans_enabled']);
    if (parsed !== null) return parsed;
  }
  return isMidtransConfigured();
}

export async function getPublicPricingConfig(): Promise<{
  planPrices: { pro_monthly: number; pro_yearly: number };
  adminWhatsapp: string;
  midtransEnabled: boolean;
  midtransConfigured: boolean;
  midtransMode: 'sandbox' | 'production';
  midtransDiagnostics: MidtransDiagnostics;
  currency: 'IDR';
}> {
  const diagnostics = getMidtransDiagnostics();
  const configured = diagnostics.configured;
  const mode = diagnostics.mode;
  try {
    if (!process.env.SQL_HOST) {
      return {
        planPrices: { ...DEFAULT_PLAN_PRICES },
        adminWhatsapp: ADMIN_WHATSAPP_DEFAULT,
        midtransEnabled: !diagnostics.envDisabled && configured,
        midtransConfigured: configured,
        midtransMode: mode,
        midtransDiagnostics: diagnostics,
        currency: 'IDR',
      };
    }
    const rows = await db.select().from(appSettings);
    const map: Record<string, unknown> = {};
    for (const r of rows) map[r.key] = r.value;
    const rawPrices = map['plan_prices'] as { pro_monthly?: unknown; pro_yearly?: unknown } | undefined;
    const monthly = Number(rawPrices?.pro_monthly);
    const yearly = Number(rawPrices?.pro_yearly);
    return {
      planPrices: {
        pro_monthly: Number.isFinite(monthly) && monthly > 0 ? Math.round(monthly) : DEFAULT_PLAN_PRICES.pro_monthly,
        pro_yearly: Number.isFinite(yearly) && yearly > 0 ? Math.round(yearly) : DEFAULT_PLAN_PRICES.pro_yearly,
      },
      adminWhatsapp: parseSettingWhatsapp(map['admin_whatsapp']),
      midtransEnabled: resolveMidtransEnabled(map),
      midtransConfigured: configured,
      midtransMode: mode,
      midtransDiagnostics: diagnostics,
      currency: 'IDR',
    };
  } catch (error) {
    console.error('Failed to load public pricing config, using safe defaults:', error);
    return {
      planPrices: { ...DEFAULT_PLAN_PRICES },
      adminWhatsapp: ADMIN_WHATSAPP_DEFAULT,
      midtransEnabled: !diagnostics.envDisabled && configured,
      midtransConfigured: configured,
      midtransMode: mode,
      midtransDiagnostics: diagnostics,
      currency: 'IDR',
    };
  }
}

export async function getOrCreateProfile(
  uid: string,
  email: string,
  displayName?: string,
  emailVerified = false
) {
  try {
    const adminFlag = isEmailAdmin(email, process.env.ADMIN_EMAILS, emailVerified);
    const existing = await db
      .insert(profiles)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'Pengguna KaitoFin',
        isAdmin: adminFlag,
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: { email, isAdmin: adminFlag, updatedAt: new Date() },
      })
      .returning();

    const profile = existing[0];

    // Ensure personal workspace exists atomically — starts completely clean (0 accounts/categories)
    const existingWorkspaces = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.ownerId, profile.id));

    let personalWs = existingWorkspaces.find((w) => w.type === 'personal');
    if (!personalWs) {
      const created = await db
        .insert(workspaces)
        .values({
          ownerId: profile.id,
          type: 'personal',
          name: 'Keuangan Pribadi',
          currency: profile.defaultCurrency,
        })
        .onConflictDoNothing()
        .returning();

      personalWs = created[0];
      if (!personalWs) {
        const refetch = await db
          .select()
          .from(workspaces)
          .where(and(eq(workspaces.ownerId, profile.id), eq(workspaces.type, 'personal')));
        personalWs = refetch[0];
      }
    }

    // Ensure subscription row exists
    const existingSub = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, profile.id));
    if (existingSub.length === 0) {
      await db.insert(subscriptions).values({
        userId: profile.id,
        plan: 'free',
        status: 'active',
        source: 'manual_wa',
      });
    }

    return profile;
  } catch (error) {
    console.error('Failed to get/create profile:', error);
    throw new Error('Gagal memuat profil pengguna dari database.', { cause: error });
  }
}

export async function isProActive(userId: string): Promise<boolean> {
  const subs = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.updatedAt));
  const latest = subs[0];
  if (!latest || latest.plan !== 'pro' || latest.status !== 'active') return false;
  if (latest.endsAt && new Date(latest.endsAt).getTime() < Date.now()) {
    return false;
  }
  return true;
}

export async function verifyWorkspaceOwnership(userId: string, workspaceId: string) {
  const rows = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.id, workspaceId), eq(workspaces.ownerId, userId)));
  const ws = rows[0];
  if (!ws) {
    throw new Error('FORBIDDEN_WORKSPACE');
  }
  if (ws.type === 'business') {
    const pro = await isProActive(userId);
    if (!pro) {
      throw new Error('PRO_REQUIRED');
    }
  }
  return ws;
}

export async function activateOrExtendProSubscriptionTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  params: {
    userId: string;
    plan: 'pro_monthly' | 'pro_yearly';
    pricePaid: string;
    paymentRef: string;
    source: 'manual_wa' | 'midtrans' | 'admin_grant';
    grantedBy?: string | null;
    auditEntityId: string;
    auditAction: string;
  }
) {
  const months = params.plan === 'pro_yearly' ? 12 : 1;
  const now = new Date();

  const existingSubs = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, params.userId))
    .orderBy(desc(subscriptions.updatedAt));
  const currentSub = existingSubs[0];

  const baseDate =
    currentSub?.plan === 'pro' &&
    currentSub.status === 'active' &&
    currentSub.endsAt &&
    new Date(currentSub.endsAt).getTime() > now.getTime()
      ? new Date(currentSub.endsAt)
      : now;

  const endsAt = new Date(baseDate);
  endsAt.setMonth(endsAt.getMonth() + months);

  if (currentSub) {
    await tx
      .update(subscriptions)
      .set({
        plan: 'pro',
        billingPeriod: months === 12 ? 'yearly' : 'monthly',
        status: 'active',
        startsAt: currentSub.status === 'active' && currentSub.plan === 'pro' && currentSub.endsAt && new Date(currentSub.endsAt).getTime() > now.getTime() ? currentSub.startsAt : now,
        endsAt,
        pricePaid: params.pricePaid,
        paymentRef: params.paymentRef,
        source: params.source,
        grantedBy: params.grantedBy ?? null,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, currentSub.id));
  } else {
    await tx.insert(subscriptions).values({
      userId: params.userId,
      plan: 'pro',
      billingPeriod: months === 12 ? 'yearly' : 'monthly',
      status: 'active',
      startsAt: now,
      endsAt,
      pricePaid: params.pricePaid,
      paymentRef: params.paymentRef,
      source: params.source,
      grantedBy: params.grantedBy ?? null,
    });
  }

  // Provision clean empty business workspace if missing (zero seeded data)
  const existingBiz = await tx
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.ownerId, params.userId), eq(workspaces.type, 'business')));
  if (existingBiz.length === 0) {
    const [bizWs] = await tx
      .insert(workspaces)
      .values({
        ownerId: params.userId,
        type: 'business',
        name: 'Usaha Saya',
        currency: 'IDR',
      })
      .returning();
    await tx.insert(businessProfiles).values({
      workspaceId: bizWs.id,
      businessName: 'Usaha Saya',
    });
  }

  await tx.insert(auditLogs).values({
    userId: params.grantedBy ?? params.userId,
    action: params.auditAction,
    entity: 'subscriptions',
    entityId: params.auditEntityId,
    details: { plan: params.plan, source: params.source, paymentRef: params.paymentRef },
  });

  return { endsAt };
}

export async function loadFullUserState(
  uid: string,
  email: string,
  displayName?: string,
  emailVerified = false
): Promise<KaitoFinState> {
  try {
    const profile = await getOrCreateProfile(uid, email, displayName, emailVerified);
    const userWorkspaces = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.ownerId, profile.id));

    const wsIds = userWorkspaces.map((w) => w.id);
    const personalWs = userWorkspaces.find((w) => w.type === 'personal') || userWorkspaces[0];
    const businessWs = userWorkspaces.find((w) => w.type === 'business') || null;

    const subRows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, profile.id))
      .orderBy(desc(subscriptions.updatedAt));
    const latestSub = subRows[0];
    const now = Date.now();
    const expired =
      latestSub?.plan === 'pro' &&
      latestSub?.endsAt !== null &&
      latestSub?.endsAt !== undefined &&
      new Date(latestSub.endsAt).getTime() < now;

    const proActive = latestSub?.plan === 'pro' && latestSub.status === 'active' && !expired;

    const today = getTodayJakarta();
    const quotaRows = await db
      .select()
      .from(usageQuotas)
      .where(
        and(
          eq(usageQuotas.userId, profile.id),
          eq(usageQuotas.feature, 'ai_daily'),
          eq(usageQuotas.periodStart, today)
        )
      );

    const settingsRows = await db.select().from(appSettings);
    const settingsObj: Record<string, unknown> = {};
    for (const r of settingsRows) settingsObj[r.key] = r.value;

    const freeAiLimit = Number(settingsObj['free_ai_daily_limit'] ?? process.env.AI_FREE_DAILY_LIMIT ?? 5);

    const allAccounts: KaitoFinState['accounts'] = [];
    const allCategories: KaitoFinState['categories'] = [];
    const allTransactions: KaitoFinState['transactions'] = [];
    const allBudgets: KaitoFinState['budgets'] = [];
    const allRecurring: KaitoFinState['recurringRules'] = [];
    const allLiabilities: KaitoFinState['liabilities'] = [];
    const allOtherAssets: KaitoFinState['otherAssets'] = [];
    const allInvestments: KaitoFinState['investments'] = [];
    const allGoals: KaitoFinState['goals'] = [];
    const allTemplates: KaitoFinState['templates'] = [];
    const allProducts: KaitoFinState['products'] = [];
    const allCustomers: KaitoFinState['customers'] = [];
    const allInvoices: KaitoFinState['invoices'] = [];

    for (const wsId of wsIds) {
      const [accs, cats, txs, bgs, recs, liabs, oas, invs, gls, tpls, prods, custs, invcs] =
        await Promise.all([
          db.select().from(accounts).where(eq(accounts.workspaceId, wsId)),
          db.select().from(categories).where(eq(categories.workspaceId, wsId)),
          db
            .select()
            .from(transactions)
            .where(and(eq(transactions.workspaceId, wsId), isNull(transactions.deletedAt)))
            .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt)),
          db.select().from(budgets).where(eq(budgets.workspaceId, wsId)),
          db.select().from(recurringRules).where(eq(recurringRules.workspaceId, wsId)),
          db.select().from(liabilities).where(eq(liabilities.workspaceId, wsId)),
          db.select().from(otherAssets).where(eq(otherAssets.workspaceId, wsId)),
          db.select().from(investments).where(eq(investments.workspaceId, wsId)),
          db.select().from(financialGoals).where(eq(financialGoals.workspaceId, wsId)),
          db.select().from(transactionTemplates).where(eq(transactionTemplates.workspaceId, wsId)),
          db.select().from(products).where(eq(products.workspaceId, wsId)),
          db.select().from(customers).where(eq(customers.workspaceId, wsId)),
          db.select().from(invoices).where(eq(invoices.workspaceId, wsId)),
        ]);

      allAccounts.push(
        ...accs.map((a) => ({
          ...a,
          kind: a.kind as KaitoFinState['accounts'][number]['kind'],
        }))
      );
      allCategories.push(
        ...cats.map((c) => ({
          ...c,
          kind: c.kind as CategoryKind,
          archivedAt: c.archivedAt ? c.archivedAt.toISOString() : null,
        }))
      );
      allTransactions.push(
        ...txs.map((t) => ({
          ...t,
          type: t.type as KaitoFinState['transactions'][number]['type'],
          reimbursementStatus: t.reimbursementStatus as 'pending' | 'settled' | null,
          occurredAt: t.occurredAt.toISOString(),
          deletedAt: t.deletedAt ? t.deletedAt.toISOString() : null,
        }))
      );
      allBudgets.push(...bgs);
      allRecurring.push(
        ...recs.map((r) => ({
          ...r,
          type: r.type as 'expense' | 'income',
          frequency: r.frequency as KaitoFinState['recurringRules'][number]['frequency'],
        }))
      );
      allLiabilities.push(
        ...liabs.map((l) => ({
          ...l,
          kind: l.kind as KaitoFinState['liabilities'][number]['kind'],
          closedAt: l.closedAt ? l.closedAt.toISOString() : null,
        }))
      );
      allOtherAssets.push(...oas);
      allInvestments.push(
        ...invs.map((i) => ({
          ...i,
          kind: i.kind as KaitoFinState['investments'][number]['kind'],
          history: i.history ?? [],
        }))
      );
      allGoals.push(
        ...gls.map((g) => ({
          ...g,
          achievedAt: g.achievedAt ? g.achievedAt.toISOString() : null,
        }))
      );
      allTemplates.push(
        ...tpls.map((t) => ({
          ...t,
          type: t.type as 'expense' | 'income',
        }))
      );
      allProducts.push(...prods);
      allCustomers.push(...custs);
      allInvoices.push(
        ...invcs.map((inv) => ({
          ...inv,
          status: inv.status as KaitoFinState['invoices'][number]['status'],
          items: inv.items ?? [],
        }))
      );
    }

    let bizProfile = null;
    if (businessWs) {
      const bp = await db
        .select()
        .from(businessProfiles)
        .where(eq(businessProfiles.workspaceId, businessWs.id));
      if (bp[0]) {
        bizProfile = bp[0];
      }
    }

    const reqRows = profile.isAdmin
      ? await db
          .select({
            id: subscriptionRequests.id,
            userId: subscriptionRequests.userId,
            userEmail: profiles.email,
            code: subscriptionRequests.code,
            plan: subscriptionRequests.plan,
            priceQuoted: subscriptionRequests.priceQuoted,
            status: subscriptionRequests.status,
            note: subscriptionRequests.note,
            paymentRef: subscriptionRequests.paymentRef,
            createdAt: subscriptionRequests.createdAt,
          })
          .from(subscriptionRequests)
          .innerJoin(profiles, eq(subscriptionRequests.userId, profiles.id))
          .orderBy(desc(subscriptionRequests.createdAt))
      : await db
          .select()
          .from(subscriptionRequests)
          .where(eq(subscriptionRequests.userId, profile.id))
          .orderBy(desc(subscriptionRequests.createdAt));

    return {
      mode: 'cloud',
      profile: {
        ...profile,
        onboardedAt: profile.onboardedAt ? profile.onboardedAt.toISOString() : null,
      },
      subscription: {
        id: latestSub?.id,
        plan: (latestSub?.plan as 'free' | 'pro') || 'free',
        billingPeriod: (latestSub?.billingPeriod as 'monthly' | 'yearly' | null) ?? null,
        status: expired ? 'expired' : ((latestSub?.status as 'active' | 'expired' | 'cancelled') || 'active'),
        startsAt: latestSub?.startsAt ? latestSub.startsAt.toISOString() : new Date().toISOString(),
        endsAt: latestSub?.endsAt ? latestSub.endsAt.toISOString() : null,
        source: latestSub?.source || 'manual_wa',
      },
      subscriptionRequests: reqRows.map((r) => ({
        id: r.id,
        userId: r.userId,
        userEmail: 'userEmail' in r ? r.userEmail : profile.email,
        code: r.code,
        plan: r.plan as 'pro_monthly' | 'pro_yearly',
        priceQuoted: r.priceQuoted,
        status: r.status as KaitoFinState['subscriptionRequests'][number]['status'],
        note: r.note,
        paymentRef: r.paymentRef,
        createdAt: r.createdAt.toISOString(),
      })),
      workspaces: userWorkspaces.map((w) => ({
        id: w.id,
        type: w.type as 'personal' | 'business',
        name: w.name,
        currency: w.currency,
      })),
      activeWorkspaceId: personalWs.id,
      businessProfile: bizProfile,
      accounts: allAccounts,
      categories: allCategories,
      transactions: allTransactions,
      budgets: allBudgets,
      recurringRules: allRecurring,
      liabilities: allLiabilities,
      otherAssets: allOtherAssets,
      investments: allInvestments,
      goals: allGoals,
      templates: allTemplates,
      products: allProducts,
      customers: allCustomers,
      invoices: allInvoices,
      aiQuota: {
        used: quotaRows[0]?.used ?? 0,
        limit: freeAiLimit,
        unlimited: proActive,
        resetsAt: `${today}T23:59:59+07:00`,
      },
      appSettings: {
        plan_prices: (settingsObj['plan_prices'] as { pro_monthly: number; pro_yearly: number }) || {
          pro_monthly: 14900,
          pro_yearly: 149000,
        },
        admin_whatsapp: parseSettingWhatsapp(settingsObj['admin_whatsapp']),
        wa_message_template: String(
          settingsObj['wa_message_template'] ||
            'Halo Admin KaitoFin, saya ingin aktivasi paket {{plan}} dengan kode {{code}} untuk akun {{email}}.'
        ),
        free_ai_daily_limit: freeAiLimit,
        midtrans_enabled: resolveMidtransEnabled(settingsObj),
      },
    };
  } catch (error) {
    console.error('Failed to load full user state:', error);
    throw new Error('Gagal memuat data keuangan Anda.', { cause: error });
  }
}

export async function createAtomicTransaction(params: {
  userId: string;
  workspaceId: string;
  type: 'expense' | 'income' | 'transfer' | 'investment' | 'owner_contribution' | 'owner_withdrawal';
  amount: string;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  liabilityId?: string | null;
  occurredOn: string;
  description: string;
  notes?: string | null;
  paymentMethod?: string | null;
  reimbursementStatus?: 'pending' | 'settled' | null;
  idempotencyKey?: string | null;
}) {
  const ws = await verifyWorkspaceOwnership(params.userId, params.workspaceId);

  if (
    (params.type === 'owner_contribution' || params.type === 'owner_withdrawal') &&
    ws.type !== 'business'
  ) {
    throw new Error('BUSINESS_ONLY_TX_TYPE');
  }

  const amountCents = parseMoneyToCents(params.amount);
  if (amountCents <= 0) throw new Error('INVALID_AMOUNT');

  return db.transaction(async (tx) => {
    if (params.idempotencyKey) {
      const dup = await tx
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.workspaceId, params.workspaceId),
            eq(transactions.idempotencyKey, params.idempotencyKey)
          )
        );
      if (dup[0]) return dup[0];
    }

    const wsAccounts = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.workspaceId, params.workspaceId));
    const sourceAcc = wsAccounts.find((a) => a.id === params.accountId);
    if (!sourceAcc) throw new Error('ACCOUNT_NOT_FOUND');

    if (params.type === 'transfer') {
      if (!params.toAccountId || params.toAccountId === params.accountId) {
        throw new Error('INVALID_TRANSFER_ACCOUNTS');
      }
      const destAcc = wsAccounts.find((a) => a.id === params.toAccountId);
      if (!destAcc) throw new Error('DEST_ACCOUNT_NOT_FOUND');
    } else if (params.categoryId) {
      const catRows = await tx
        .select()
        .from(categories)
        .where(and(eq(categories.id, params.categoryId), eq(categories.workspaceId, params.workspaceId)));
      if (!catRows[0]) throw new Error('CATEGORY_NOT_FOUND');
    }

    if (
      params.type === 'expense' ||
      params.type === 'transfer' ||
      params.type === 'investment' ||
      params.type === 'owner_withdrawal'
    ) {
      const wsTxs = await tx
        .select()
        .from(transactions)
        .where(and(eq(transactions.workspaceId, params.workspaceId), isNull(transactions.deletedAt)));
      const balances = calculateAccountBalances(
        wsAccounts.map((a) => ({ ...a, kind: a.kind as KaitoFinState['accounts'][number]['kind'] })),
        wsTxs.map((t) => ({
          ...t,
          type: t.type as KaitoFinState['transactions'][number]['type'],
          reimbursementStatus: t.reimbursementStatus as 'pending' | 'settled' | null,
          occurredAt: t.occurredAt.toISOString(),
          deletedAt: null,
        }))
      );
      const check = canWithdrawFromAccount(
        { ...sourceAcc, kind: sourceAcc.kind as KaitoFinState['accounts'][number]['kind'] },
        balances[sourceAcc.id] ?? 0,
        amountCents
      );
      if (!check.allowed) {
        throw new Error(`INSUFFICIENT_BALANCE:${check.reason}`);
      }
    }

    const inserted = await tx
      .insert(transactions)
      .values({
        workspaceId: params.workspaceId,
        type: params.type,
        amount: params.amount,
        accountId: params.accountId,
        toAccountId: params.type === 'transfer' ? params.toAccountId ?? null : null,
        categoryId: params.type === 'transfer' ? null : params.categoryId ?? null,
        liabilityId: params.type === 'transfer' ? null : params.liabilityId ?? null,
        occurredOn: params.occurredOn,
        description: params.description,
        notes: params.notes ?? null,
        paymentMethod: params.paymentMethod ?? null,
        reimbursementStatus: params.type === 'expense' ? params.reimbursementStatus ?? null : null,
        idempotencyKey: params.idempotencyKey ?? null,
        createdBy: params.userId,
      })
      .returning();

    await tx.insert(auditLogs).values({
      userId: params.userId,
      workspaceId: params.workspaceId,
      action: 'transaction.create',
      entity: 'transactions',
      entityId: inserted[0].id,
      details: { type: params.type },
    });

    return inserted[0];
  });
}

export async function updateAtomicTransaction(params: {
  userId: string;
  workspaceId: string;
  transactionId: string;
  type: 'expense' | 'income' | 'transfer' | 'investment' | 'owner_contribution' | 'owner_withdrawal';
  amount: string;
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  liabilityId?: string | null;
  occurredOn: string;
  description: string;
  notes?: string | null;
  paymentMethod?: string | null;
  reimbursementStatus?: 'pending' | 'settled' | null;
}) {
  const ws = await verifyWorkspaceOwnership(params.userId, params.workspaceId);

  if (
    (params.type === 'owner_contribution' || params.type === 'owner_withdrawal') &&
    ws.type !== 'business'
  ) {
    throw new Error('BUSINESS_ONLY_TX_TYPE');
  }

  const amountCents = parseMoneyToCents(params.amount);
  if (amountCents <= 0) throw new Error('INVALID_AMOUNT');

  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.id, params.transactionId),
          eq(transactions.workspaceId, params.workspaceId),
          isNull(transactions.deletedAt)
        )
      );
    const existing = existingRows[0];
    if (!existing) throw new Error('TX_NOT_FOUND');

    const wsAccounts = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.workspaceId, params.workspaceId));
    const sourceAcc = wsAccounts.find((a) => a.id === params.accountId);
    if (!sourceAcc) throw new Error('ACCOUNT_NOT_FOUND');

    if (params.type === 'transfer') {
      if (!params.toAccountId || params.toAccountId === params.accountId) {
        throw new Error('INVALID_TRANSFER_ACCOUNTS');
      }
      const destAcc = wsAccounts.find((a) => a.id === params.toAccountId);
      if (!destAcc) throw new Error('DEST_ACCOUNT_NOT_FOUND');
    } else if (params.categoryId) {
      const catRows = await tx
        .select()
        .from(categories)
        .where(and(eq(categories.id, params.categoryId), eq(categories.workspaceId, params.workspaceId)));
      if (!catRows[0]) throw new Error('CATEGORY_NOT_FOUND');
    }

    // Recompute all balances atomically with the updated transaction replacing the previous version
    const wsTxs = await tx
      .select()
      .from(transactions)
      .where(and(eq(transactions.workspaceId, params.workspaceId), isNull(transactions.deletedAt)));

    const simulatedTxs: KaitoFinState['transactions'] = wsTxs.map((t) => {
      if (t.id !== params.transactionId) {
        return {
          ...t,
          type: t.type as KaitoFinState['transactions'][number]['type'],
          reimbursementStatus: t.reimbursementStatus as 'pending' | 'settled' | null,
          occurredAt: t.occurredAt.toISOString(),
          deletedAt: null,
        };
      }
      return {
        ...t,
        type: params.type,
        amount: params.amount,
        accountId: params.accountId,
        toAccountId: params.type === 'transfer' ? params.toAccountId ?? null : null,
        categoryId: params.type === 'transfer' ? null : params.categoryId ?? null,
        liabilityId: params.type === 'transfer' ? null : params.liabilityId ?? null,
        occurredOn: params.occurredOn,
        description: params.description,
        reimbursementStatus: params.type === 'expense' ? params.reimbursementStatus ?? null : null,
        occurredAt: t.occurredAt.toISOString(),
        deletedAt: null,
      };
    });

    const typedAccounts = wsAccounts.map((a) => ({
      ...a,
      kind: a.kind as KaitoFinState['accounts'][number]['kind'],
    }));
    const nextBalances = calculateAccountBalances(typedAccounts, simulatedTxs);

    const affectedAccountIds = new Set<string>(
      [existing.accountId, existing.toAccountId, params.accountId, params.toAccountId].filter(
        (id): id is string => Boolean(id)
      )
    );

    for (const accId of affectedAccountIds) {
      const acc = typedAccounts.find((a) => a.id === accId);
      if (!acc) continue;
      const nextBal = nextBalances[accId] ?? 0;
      if (!acc.allowNegative && nextBal < 0) {
        throw new Error(
          `INSUFFICIENT_BALANCE:Saldo rekening "${acc.name}" tidak boleh negatif setelah perubahan transaksi.`
        );
      }
    }

    const updated = await tx
      .update(transactions)
      .set({
        type: params.type,
        amount: params.amount,
        accountId: params.accountId,
        toAccountId: params.type === 'transfer' ? params.toAccountId ?? null : null,
        categoryId: params.type === 'transfer' ? null : params.categoryId ?? null,
        liabilityId: params.type === 'transfer' ? null : params.liabilityId ?? null,
        occurredOn: params.occurredOn,
        description: params.description,
        notes: params.notes ?? null,
        paymentMethod: params.paymentMethod ?? null,
        reimbursementStatus: params.type === 'expense' ? params.reimbursementStatus ?? null : null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(transactions.id, params.transactionId),
          eq(transactions.workspaceId, params.workspaceId),
          isNull(transactions.deletedAt)
        )
      )
      .returning();

    await tx.insert(auditLogs).values({
      userId: params.userId,
      workspaceId: params.workspaceId,
      action: 'transaction.update',
      entity: 'transactions',
      entityId: params.transactionId,
      details: {
        previousType: existing.type,
        nextType: params.type,
        previousAmount: existing.amount,
        nextAmount: params.amount,
      },
    });

    return updated[0];
  });
}

export async function softDeleteAtomicTransaction(
  userId: string,
  workspaceId: string,
  transactionId: string
) {
  await verifyWorkspaceOwnership(userId, workspaceId);

  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.id, transactionId),
          eq(transactions.workspaceId, workspaceId),
          isNull(transactions.deletedAt)
        )
      );
    const existing = existingRows[0];
    if (!existing) {
      throw new Error('TX_NOT_FOUND');
    }

    // Ensure deleting an income or incoming transfer cannot push a non-negative account below 0
    if (
      existing.type === 'income' ||
      existing.type === 'owner_contribution' ||
      existing.type === 'transfer'
    ) {
      const wsAccounts = await tx
        .select()
        .from(accounts)
        .where(eq(accounts.workspaceId, workspaceId));
      const wsTxs = await tx
        .select()
        .from(transactions)
        .where(and(eq(transactions.workspaceId, workspaceId), isNull(transactions.deletedAt)));

      const typedAccounts = wsAccounts.map((a) => ({
        ...a,
        kind: a.kind as KaitoFinState['accounts'][number]['kind'],
      }));
      const remainingTxs = wsTxs
        .filter((t) => t.id !== transactionId)
        .map((t) => ({
          ...t,
          type: t.type as KaitoFinState['transactions'][number]['type'],
          reimbursementStatus: t.reimbursementStatus as 'pending' | 'settled' | null,
          occurredAt: t.occurredAt.toISOString(),
          deletedAt: null,
        }));
      const nextBalances = calculateAccountBalances(typedAccounts, remainingTxs);
      const affectedIds = [existing.accountId, existing.toAccountId].filter(
        (id): id is string => Boolean(id)
      );
      for (const accId of affectedIds) {
        const acc = typedAccounts.find((a) => a.id === accId);
        if (acc && !acc.allowNegative && (nextBalances[accId] ?? 0) < 0) {
          throw new Error(
            `INSUFFICIENT_BALANCE:Tidak dapat menghapus transaksi ini karena saldo rekening "${acc.name}" akan menjadi negatif.`
          );
        }
      }
    }

    const updated = await tx
      .update(transactions)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(transactions.id, transactionId),
          eq(transactions.workspaceId, workspaceId),
          isNull(transactions.deletedAt)
        )
      )
      .returning();

    if (!updated[0]) {
      throw new Error('TX_NOT_FOUND');
    }

    await tx.insert(auditLogs).values({
      userId,
      workspaceId,
      action: 'transaction.soft_delete',
      entity: 'transactions',
      entityId: transactionId,
      details: {
        type: existing.type,
        amount: existing.amount,
        accountId: existing.accountId,
      },
    });
    return updated[0];
  });
}

export async function checkAiQuotaAvailable(
  userId: string
): Promise<{ allowed: boolean; used: number; limit: number; unlimited: boolean }> {
  const pro = await isProActive(userId);
  const today = getTodayJakarta();
  const limit = Number(process.env.AI_FREE_DAILY_LIMIT || 5);
  if (pro) {
    return { allowed: true, used: 0, limit, unlimited: true };
  }

  const existing = await db
    .select()
    .from(usageQuotas)
    .where(
      and(
        eq(usageQuotas.userId, userId),
        eq(usageQuotas.feature, 'ai_daily'),
        eq(usageQuotas.periodStart, today)
      )
    );
  const current = existing[0];
  if (!current) {
    return { allowed: true, used: 0, limit, unlimited: false };
  }
  return {
    allowed: current.used < current.limitValue,
    used: current.used,
    limit: current.limitValue,
    unlimited: false,
  };
}

export async function consumeAiQuotaIfNeeded(
  userId: string
): Promise<{ allowed: boolean; used: number; limit: number; unlimited: boolean }> {
  const pro = await isProActive(userId);
  const today = getTodayJakarta();
  const limit = Number(process.env.AI_FREE_DAILY_LIMIT || 5);
  if (pro) {
    return { allowed: true, used: 0, limit, unlimited: true };
  }

  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(usageQuotas)
      .where(
        and(
          eq(usageQuotas.userId, userId),
          eq(usageQuotas.feature, 'ai_daily'),
          eq(usageQuotas.periodStart, today)
        )
      );
    const current = existing[0];
    if (current && current.used >= current.limitValue) {
      return { allowed: false, used: current.used, limit: current.limitValue, unlimited: false };
    }
    if (!current) {
      await tx.insert(usageQuotas).values({
        userId,
        feature: 'ai_daily',
        periodStart: today,
        used: 1,
        limitValue: limit,
      });
      return { allowed: true, used: 1, limit, unlimited: false };
    }
    const nextUsed = current.used + 1;
    await tx
      .update(usageQuotas)
      .set({ used: nextUsed })
      .where(eq(usageQuotas.id, current.id));
    return { allowed: true, used: nextUsed, limit: current.limitValue, unlimited: false };
  });
}

export async function confirmRecurringRuleAtomic(
  userId: string,
  workspaceId: string,
  ruleId: string,
  skipOnly: boolean
) {
  await verifyWorkspaceOwnership(userId, workspaceId);
  return db.transaction(async (tx) => {
    const found = await tx
      .select()
      .from(recurringRules)
      .where(and(eq(recurringRules.id, ruleId), eq(recurringRules.workspaceId, workspaceId)));
    const rule = found[0];
    if (!rule) throw new Error('RECURRING_NOT_FOUND');

    const nextDue = advanceRecurringDate(
      rule.nextDueOn,
      rule.frequency as KaitoFinState['recurringRules'][number]['frequency']
    );

    if (!skipOnly && rule.accountId) {
      await tx.insert(transactions).values({
        workspaceId,
        type: rule.type,
        amount: rule.amount,
        accountId: rule.accountId,
        categoryId: rule.categoryId,
        occurredOn: rule.nextDueOn,
        description: rule.title,
        createdBy: userId,
      });
    }

    await tx
      .update(recurringRules)
      .set({ nextDueOn: nextDue })
      .where(eq(recurringRules.id, rule.id));

    return { nextDue };
  });
}
