import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq, isNull, or } from 'drizzle-orm';
import { db } from '@/src/db/index.ts';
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
  workspaces,
} from '@/src/db/schema.ts';
import { verifyBearerDetailed } from '@/src/lib/auth-server.ts';
import {
  confirmRecurringRuleAtomic,
  getOrCreateProfile,
  verifyWorkspaceOwnership,
} from '@/src/db/service.ts';
import { getTodayJakarta, normalizeWhatsappNumber } from '@/lib/seed-data';

const actionSchema = z.object({
  action: z.string(),
  workspaceId: z.string().uuid().optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(req: Request) {
  const auth = await verifyBearerDetailed(req);
  if (auth.status !== 'ok') {
    const code =
      auth.status === 'expired'
        ? 'TOKEN_EXPIRED'
        : auth.status === 'invalid'
          ? 'INVALID_TOKEN'
          : 'UNAUTHENTICATED';
    return NextResponse.json(
      { error: { code, message: 'Silakan masuk terlebih dahulu.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const decoded = auth.decoded;

  try {
    const parsed = actionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Payload tidak valid.' } },
        { status: 422 }
      );
    }

    const { action, workspaceId, payload } = parsed.data;
    const profile = await getOrCreateProfile(
      decoded.uid,
      decoded.email || `${decoded.uid}@kaitofin.app`,
      decoded.name
    );

    if (action === 'profile.update') {
      await db
        .update(profiles)
        .set({
          displayName: typeof payload.displayName === 'string' ? payload.displayName : profile.displayName,
          defaultCurrency: typeof payload.defaultCurrency === 'string' ? payload.defaultCurrency : profile.defaultCurrency,
          monthStartDay:
            typeof payload.monthStartDay === 'number'
              ? Math.max(1, Math.min(28, payload.monthStartDay))
              : profile.monthStartDay,
          hideAmounts: typeof payload.hideAmounts === 'boolean' ? payload.hideAmounts : profile.hideAmounts,
          darkMode: typeof payload.darkMode === 'boolean' ? payload.darkMode : profile.darkMode,
          onboardedAt: payload.completeOnboarding ? new Date() : profile.onboardedAt,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, profile.id));
      return NextResponse.json({ data: { ok: true } });
    }

    if (action === 'subscription.request') {
      const plan = payload.plan === 'pro_yearly' ? 'pro_yearly' : 'pro_monthly';
      const priceQuoted = plan === 'pro_yearly' ? '149000.00' : '14900.00';
      const code = `KF-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const inserted = await db
        .insert(subscriptionRequests)
        .values({
          userId: profile.id,
          code,
          plan,
          priceQuoted,
          status: 'requested',
          note: typeof payload.note === 'string' ? payload.note : null,
        })
        .returning();
      return NextResponse.json({ data: inserted[0] }, { status: 201 });
    }

    if (action === 'admin.activate_subscription') {
      if (!profile.isAdmin) {
        return NextResponse.json(
          { error: { code: 'FORBIDDEN', message: 'Hanya admin yang dapat mengaktifkan paket.' } },
          { status: 403 }
        );
      }
      const requestId = String(payload.requestId || '');
      const paymentRef = String(payload.paymentRef || 'MANUAL-WA');
      const reqRows = await db
        .select()
        .from(subscriptionRequests)
        .where(eq(subscriptionRequests.id, requestId));
      const targetReq = reqRows[0];
      if (!targetReq) {
        return NextResponse.json(
          { error: { code: 'NOT_FOUND', message: 'Permintaan tidak ditemukan.' } },
          { status: 404 }
        );
      }
      if (targetReq.status === 'activated') {
        return NextResponse.json({ data: { alreadyActivated: true } });
      }

      const months = targetReq.plan === 'pro_yearly' ? 12 : 1;
      const now = new Date();
      const endsAt = new Date(now);
      endsAt.setMonth(endsAt.getMonth() + months);

      await db.transaction(async (tx) => {
        await tx
          .update(subscriptionRequests)
          .set({
            status: 'activated',
            paymentRef,
            handledBy: profile.id,
            handledAt: now,
          })
          .where(eq(subscriptionRequests.id, targetReq.id));

        await tx
          .update(subscriptions)
          .set({
            plan: 'pro',
            billingPeriod: months === 12 ? 'yearly' : 'monthly',
            status: 'active',
            startsAt: now,
            endsAt,
            pricePaid: targetReq.priceQuoted,
            paymentRef,
            source: 'manual_wa',
            grantedBy: profile.id,
            updatedAt: now,
          })
          .where(eq(subscriptions.userId, targetReq.userId));

        // Provision clean empty business workspace if missing (no seeded demo data)
        const existingBiz = await tx
          .select()
          .from(workspaces)
          .where(and(eq(workspaces.ownerId, targetReq.userId), eq(workspaces.type, 'business')));
        if (existingBiz.length === 0) {
          const [bizWs] = await tx
            .insert(workspaces)
            .values({
              ownerId: targetReq.userId,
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
          userId: profile.id,
          action: 'admin.activate_subscription',
          entity: 'subscriptions',
          entityId: targetReq.id,
          details: { plan: targetReq.plan, paymentRef },
        });
      });

      return NextResponse.json({ data: { activated: true } });
    }

    if (action === 'admin.update_settings') {
      if (!profile.isAdmin) {
        return NextResponse.json(
          { error: { code: 'FORBIDDEN', message: 'Akses admin diperlukan.' } },
          { status: 403 }
        );
      }
      for (const [k, rawValue] of Object.entries(payload)) {
        let valueToSave = rawValue;
        if (k === 'admin_whatsapp' && rawValue && typeof rawValue === 'object') {
          const obj = rawValue as Record<string, unknown>;
          if (typeof obj.number === 'string') {
            valueToSave = { number: normalizeWhatsappNumber(obj.number) };
          }
        }
        await db
          .insert(appSettings)
          .values({ key: k, value: valueToSave as Record<string, unknown>, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: appSettings.key,
            set: { value: valueToSave as Record<string, unknown>, updatedAt: new Date() },
          });
      }
      return NextResponse.json({ data: { ok: true } });
    }

    // All remaining mutations require verified workspaceId ownership
    if (!workspaceId) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'workspaceId wajib disertakan.' } },
        { status: 422 }
      );
    }

    await verifyWorkspaceOwnership(profile.id, workspaceId);

    // ===== ACCOUNTS =====
    if (action === 'account.create') {
      const name = String(payload.name || '').trim();
      if (!name) {
        return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Nama rekening wajib diisi.' } }, { status: 422 });
      }
      const [created] = await db
        .insert(accounts)
        .values({
          workspaceId,
          name,
          kind: String(payload.kind || 'bank'),
          openingBalance: String(payload.openingBalance || '0.00'),
          allowNegative: Boolean(payload.allowNegative ?? false),
          icon: String(payload.icon || 'Wallet'),
          color: String(payload.color || '#C7EAF0'),
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'account.update') {
      const id = String(payload.id || '');
      const name = String(payload.name || '').trim();
      if (!id || !name) {
        return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Data rekening tidak lengkap.' } }, { status: 422 });
      }
      const updated = await db
        .update(accounts)
        .set({
          name,
          kind: String(payload.kind || 'bank'),
          openingBalance: String(payload.openingBalance ?? '0.00'),
          allowNegative: Boolean(payload.allowNegative ?? false),
          color: payload.color ? String(payload.color) : '#C7EAF0',
        })
        .where(and(eq(accounts.id, id), eq(accounts.workspaceId, workspaceId)))
        .returning();
      if (!updated[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Rekening tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: updated[0] });
    }

    if (action === 'account.delete') {
      const id = String(payload.id || '');
      if (!id) {
        return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'ID rekening wajib diisi.' } }, { status: 422 });
      }
      const activeTx = await db
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.workspaceId, workspaceId),
            isNull(transactions.deletedAt),
            or(eq(transactions.accountId, id), eq(transactions.toAccountId, id))
          )
        )
        .limit(1);
      if (activeTx.length > 0) {
        return NextResponse.json(
          {
            error: {
              code: 'ACCOUNT_IN_USE',
              message: 'Rekening masih dipakai oleh transaksi aktif. Pindahkan atau hapus transaksi terkait terlebih dahulu.',
            },
          },
          { status: 409 }
        );
      }

      const anyTx = await db
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.workspaceId, workspaceId),
            or(eq(transactions.accountId, id), eq(transactions.toAccountId, id))
          )
        )
        .limit(1);

      if (anyTx.length > 0) {
        const archived = await db
          .update(accounts)
          .set({ isActive: false })
          .where(and(eq(accounts.id, id), eq(accounts.workspaceId, workspaceId)))
          .returning();
        if (!archived[0]) {
          return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Rekening tidak ditemukan.' } }, { status: 404 });
        }
        return NextResponse.json({ data: { deleted: true, archived: true } });
      }

      const deleted = await db
        .delete(accounts)
        .where(and(eq(accounts.id, id), eq(accounts.workspaceId, workspaceId)))
        .returning();
      if (!deleted[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Rekening tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: { deleted: true, archived: false } });
    }

    // ===== OTHER ASSETS =====
    if (action === 'other_asset.create') {
      const name = String(payload.name || '').trim();
      if (!name) {
        return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Nama aset wajib diisi.' } }, { status: 422 });
      }
      const [created] = await db
        .insert(otherAssets)
        .values({
          workspaceId,
          name,
          currentValue: String(payload.currentValue || '0.00'),
          asOf: String(payload.asOf || getTodayJakarta()),
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'other_asset.update') {
      const id = String(payload.id || '');
      const name = String(payload.name || '').trim();
      if (!id || !name) {
        return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Data aset tidak lengkap.' } }, { status: 422 });
      }
      const updated = await db
        .update(otherAssets)
        .set({
          name,
          currentValue: String(payload.currentValue || '0.00'),
          asOf: String(payload.asOf || getTodayJakarta()),
        })
        .where(and(eq(otherAssets.id, id), eq(otherAssets.workspaceId, workspaceId)))
        .returning();
      if (!updated[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Aset tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: updated[0] });
    }

    if (action === 'other_asset.delete') {
      const id = String(payload.id || '');
      const deleted = await db
        .delete(otherAssets)
        .where(and(eq(otherAssets.id, id), eq(otherAssets.workspaceId, workspaceId)))
        .returning();
      if (!deleted[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Aset tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: { deleted: true } });
    }

    // ===== BUDGETS =====
    if (action === 'budget.create') {
      const [created] = await db
        .insert(budgets)
        .values({
          workspaceId,
          categoryId: String(payload.categoryId),
          amount: String(payload.amount),
          effectiveFrom: String(payload.effectiveFrom || `${getTodayJakarta().slice(0, 7)}-01`),
          alertAtPct: Number(payload.alertAtPct || 80),
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    // ===== RECURRING =====
    if (action === 'recurring.confirm' || action === 'recurring.skip') {
      const res = await confirmRecurringRuleAtomic(
        profile.id,
        workspaceId,
        String(payload.ruleId),
        action === 'recurring.skip'
      );
      return NextResponse.json({ data: res });
    }

    if (action === 'recurring.create') {
      const [created] = await db
        .insert(recurringRules)
        .values({
          workspaceId,
          title: String(payload.title),
          type: payload.type === 'income' ? 'income' : 'expense',
          amount: String(payload.amount),
          categoryId: payload.categoryId ? String(payload.categoryId) : null,
          accountId: payload.accountId ? String(payload.accountId) : null,
          frequency: String(payload.frequency || 'monthly'),
          nextDueOn: String(payload.nextDueOn),
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    // ===== LIABILITIES =====
    if (action === 'liability.create') {
      const [created] = await db
        .insert(liabilities)
        .values({
          workspaceId,
          name: String(payload.name),
          kind: String(payload.kind || 'personal_debt'),
          counterparty: String(payload.counterparty || ''),
          principal: String(payload.principal),
          dueOn: payload.dueOn ? String(payload.dueOn) : null,
          installmentAmount: payload.installmentAmount ? String(payload.installmentAmount) : null,
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'liability.update') {
      const id = String(payload.id || '');
      const updated = await db
        .update(liabilities)
        .set({
          name: String(payload.name || ''),
          kind: String(payload.kind || 'personal_debt'),
          counterparty: String(payload.counterparty || ''),
          principal: String(payload.principal || '0.00'),
          dueOn: payload.dueOn ? String(payload.dueOn) : null,
          installmentAmount: payload.installmentAmount ? String(payload.installmentAmount) : null,
        })
        .where(and(eq(liabilities.id, id), eq(liabilities.workspaceId, workspaceId)))
        .returning();
      if (!updated[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Kewajiban tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: updated[0] });
    }

    if (action === 'liability.delete') {
      const id = String(payload.id || '');
      const deleted = await db
        .delete(liabilities)
        .where(and(eq(liabilities.id, id), eq(liabilities.workspaceId, workspaceId)))
        .returning();
      if (!deleted[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Kewajiban tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: { deleted: true } });
    }

    // ===== INVESTMENTS =====
    if (action === 'investment.create') {
      const today = String(payload.updatedOn || getTodayJakarta());
      const val = String(payload.currentValue);
      const [created] = await db
        .insert(investments)
        .values({
          workspaceId,
          kind: String(payload.kind || 'mutual_fund'),
          name: String(payload.name),
          symbol: payload.symbol ? String(payload.symbol) : null,
          units: String(payload.units || '1'),
          costBasis: String(payload.costBasis),
          currentValue: val,
          history: [{ date: today, value: val }],
          updatedOn: today,
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'investment.update') {
      const invId = String(payload.id || '');
      const today = String(payload.updatedOn || getTodayJakarta());
      const val = String(payload.currentValue);
      const existing = await db
        .select()
        .from(investments)
        .where(and(eq(investments.id, invId), eq(investments.workspaceId, workspaceId)));
      if (!existing[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Investasi tidak ditemukan.' } }, { status: 404 });
      }
      const nextHistory =
        existing[0].currentValue !== val
          ? [...(existing[0].history ?? []), { date: today, value: val }]
          : existing[0].history ?? [];
      const updated = await db
        .update(investments)
        .set({
          kind: String(payload.kind || existing[0].kind),
          name: String(payload.name || existing[0].name),
          symbol: payload.symbol !== undefined ? (payload.symbol ? String(payload.symbol) : null) : existing[0].symbol,
          units: String(payload.units || existing[0].units),
          costBasis: String(payload.costBasis || existing[0].costBasis),
          currentValue: val,
          updatedOn: today,
          history: nextHistory,
        })
        .where(and(eq(investments.id, invId), eq(investments.workspaceId, workspaceId)))
        .returning();
      return NextResponse.json({ data: updated[0] });
    }

    if (action === 'investment.update_value') {
      const invId = String(payload.id);
      const val = String(payload.currentValue);
      const date = String(payload.updatedOn || getTodayJakarta());
      const existing = await db
        .select()
        .from(investments)
        .where(and(eq(investments.id, invId), eq(investments.workspaceId, workspaceId)));
      if (!existing[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Investasi tidak ditemukan.' } }, { status: 404 });
      }
      const nextHistory = [...(existing[0].history ?? []), { date, value: val }];
      await db
        .update(investments)
        .set({ currentValue: val, updatedOn: date, history: nextHistory })
        .where(eq(investments.id, invId));
      return NextResponse.json({ data: { ok: true } });
    }

    if (action === 'investment.delete') {
      const invId = String(payload.id || '');
      const deleted = await db
        .delete(investments)
        .where(and(eq(investments.id, invId), eq(investments.workspaceId, workspaceId)))
        .returning();
      if (!deleted[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Investasi tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: { deleted: true } });
    }

    // ===== GOALS =====
    if (action === 'goal.create') {
      const [created] = await db
        .insert(financialGoals)
        .values({
          workspaceId,
          name: String(payload.name),
          targetAmount: String(payload.targetAmount),
          savedAmount: String(payload.savedAmount || '0.00'),
          dueOn: payload.dueOn ? String(payload.dueOn) : null,
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'goal.update_progress') {
      const id = String(payload.id || '');
      const savedAmount = String(payload.savedAmount || '0.00');
      const updated = await db
        .update(financialGoals)
        .set({ savedAmount })
        .where(and(eq(financialGoals.id, id), eq(financialGoals.workspaceId, workspaceId)))
        .returning();
      if (!updated[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Target tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: updated[0] });
    }

    // ===== TEMPLATES =====
    if (action === 'template.create') {
      const [created] = await db
        .insert(transactionTemplates)
        .values({
          workspaceId,
          name: String(payload.name),
          type: payload.type === 'income' ? 'income' : 'expense',
          amount: String(payload.amount),
          categoryId: payload.categoryId ? String(payload.categoryId) : null,
          accountId: payload.accountId ? String(payload.accountId) : null,
          description: String(payload.description || payload.name),
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    // ===== CATEGORIES =====
    if (action === 'category.create') {
      const name = String(payload.name || '').trim();
      if (!name) {
        return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Nama kategori wajib diisi.' } }, { status: 422 });
      }
      const [created] = await db
        .insert(categories)
        .values({
          workspaceId,
          kind: payload.kind === 'income' ? 'income' : 'expense',
          name,
          icon: String(payload.icon || 'Tag'),
          color: String(payload.color || '#FFD9B8'),
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'category.update') {
      const id = String(payload.id || '');
      const name = String(payload.name || '').trim();
      if (!id || !name) {
        return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Data kategori tidak lengkap.' } }, { status: 422 });
      }
      const updated = await db
        .update(categories)
        .set({
          name,
          kind: payload.kind === 'income' ? 'income' : 'expense',
          color: String(payload.color || '#FFD9B8'),
        })
        .where(and(eq(categories.id, id), eq(categories.workspaceId, workspaceId)))
        .returning();
      if (!updated[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Kategori tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: updated[0] });
    }

    if (action === 'category.delete') {
      const id = String(payload.id || '');
      const deleted = await db
        .delete(categories)
        .where(and(eq(categories.id, id), eq(categories.workspaceId, workspaceId)))
        .returning();
      if (!deleted[0]) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Kategori tidak ditemukan.' } }, { status: 404 });
      }
      return NextResponse.json({ data: { deleted: true } });
    }

    // ===== REIMBURSEMENTS =====
    if (action === 'reimburse.settle') {
      const txId = String(payload.transactionId);
      const accountId = String(payload.accountId);
      const occurredOn = String(payload.occurredOn || getTodayJakarta());
      await db.transaction(async (tx) => {
        const origRows = await tx
          .select()
          .from(transactions)
          .where(and(eq(transactions.id, txId), eq(transactions.workspaceId, workspaceId)));
        const orig = origRows[0];
        if (!orig) throw new Error('NOT_FOUND');

        const [incomeTx] = await tx
          .insert(transactions)
          .values({
            workspaceId,
            type: 'income',
            amount: orig.amount,
            accountId,
            categoryId: orig.categoryId,
            occurredOn,
            description: `Penggantian: ${orig.description}`,
            createdBy: profile.id,
          })
          .returning();

        await tx
          .update(transactions)
          .set({ reimbursementStatus: 'settled', settledByTransactionId: incomeTx.id })
          .where(eq(transactions.id, txId));
      });
      return NextResponse.json({ data: { settled: true } });
    }

    // ===== BUSINESS PRO =====
    if (action === 'business.customer.create') {
      const [created] = await db
        .insert(customers)
        .values({
          workspaceId,
          name: String(payload.name),
          phone: payload.phone ? String(payload.phone) : null,
          address: payload.address ? String(payload.address) : null,
          notes: payload.notes ? String(payload.notes) : null,
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'business.product.create') {
      const [created] = await db
        .insert(products)
        .values({
          workspaceId,
          name: String(payload.name),
          sellPrice: String(payload.sellPrice),
          costPrice: String(payload.costPrice || '0.00'),
          category: String(payload.category || 'Produk'),
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'business.invoice.create') {
      const [created] = await db
        .insert(invoices)
        .values({
          workspaceId,
          customerId: String(payload.customerId),
          number: String(payload.number),
          issuedOn: String(payload.issuedOn),
          dueOn: String(payload.dueOn),
          status: 'sent',
          subtotal: String(payload.subtotal),
          discount: String(payload.discount || '0.00'),
          tax: String(payload.tax || '0.00'),
          total: String(payload.total),
          items: (payload.items as Array<{ description: string; qty: number; unitPrice: string; lineTotal: string }>) || [],
          notes: payload.notes ? String(payload.notes) : null,
        })
        .returning();
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (action === 'business.invoice.mark_paid') {
      const invoiceId = String(payload.invoiceId);
      const accountId = String(payload.accountId);
      const categoryId = payload.categoryId ? String(payload.categoryId) : null;
      const occurredOn = String(payload.occurredOn || getTodayJakarta());

      await db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(invoices)
          .where(and(eq(invoices.id, invoiceId), eq(invoices.workspaceId, workspaceId)));
        const inv = rows[0];
        if (!inv) throw new Error('NOT_FOUND');
        if (inv.status === 'paid' && inv.paidTransactionId) return;

        const [incomeTx] = await tx
          .insert(transactions)
          .values({
            workspaceId,
            type: 'income',
            amount: inv.total,
            accountId,
            categoryId,
            occurredOn,
            description: `Pelunasan Invoice ${inv.number}`,
            createdBy: profile.id,
          })
          .returning();

        await tx
          .update(invoices)
          .set({ status: 'paid', paidTransactionId: incomeTx.id })
          .where(eq(invoices.id, invoiceId));
      });
      return NextResponse.json({ data: { paid: true } });
    }

    return NextResponse.json(
      { error: { code: 'UNKNOWN_ACTION', message: 'Aksi tidak dikenal.' } },
      { status: 400 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'INTERNAL';
    if (msg === 'PRO_REQUIRED') {
      return NextResponse.json(
        { error: { code: 'PRO_REQUIRED', message: 'Fitur ini hanya tersedia untuk paket Pro aktif.' } },
        { status: 403 }
      );
    }
    if (msg === 'FORBIDDEN_WORKSPACE') {
      return NextResponse.json(
        { error: { code: 'FORBIDDEN', message: 'Akses ditolak.' } },
        { status: 403 }
      );
    }
    console.error('Sync route error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Terjadi kesalahan saat menyimpan data.' } },
      { status: 500 }
    );
  }
}
