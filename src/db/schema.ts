import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Pengguna KaitoFin'),
  defaultCurrency: text('default_currency').notNull().default('IDR'),
  timezone: text('timezone').notNull().default('Asia/Jakarta'),
  monthStartDay: smallint('month_start_day').notNull().default(1),
  weekStart: smallint('week_start').notNull().default(1),
  locale: text('locale').notNull().default('id-ID'),
  hideAmounts: boolean('hide_amounts').notNull().default(false),
  darkMode: boolean('dark_mode').notNull().default(false),
  onboardedAt: timestamp('onboarded_at', { withTimezone: true }),
  isAdmin: boolean('is_admin').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    plan: text('plan').notNull().default('free'), // 'free' | 'pro'
    billingPeriod: text('billing_period'), // 'monthly' | 'yearly'
    status: text('status').notNull().default('active'), // 'active' | 'expired' | 'cancelled'
    startsAt: timestamp('starts_at', { withTimezone: true }).defaultNow().notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    pricePaid: numeric('price_paid', { precision: 19, scale: 2 }),
    paymentRef: text('payment_ref'),
    source: text('source').notNull().default('manual_wa'), // 'manual_wa' | 'admin_grant' | 'midtrans'
    grantedBy: uuid('granted_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('subscriptions_user_idx').on(table.userId)]
);

export const subscriptionRequests = pgTable(
  'subscription_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    code: text('code').notNull().unique(),
    plan: text('plan').notNull(), // 'pro_monthly' | 'pro_yearly'
    priceQuoted: numeric('price_quoted', { precision: 19, scale: 2 }).notNull(),
    status: text('status').notNull().default('requested'), // 'requested' | 'contacted' | 'paid' | 'activated' | 'rejected' | 'cancelled'
    note: text('note'),
    paymentRef: text('payment_ref'),
    handledBy: uuid('handled_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    handledAt: timestamp('handled_at', { withTimezone: true }),
  },
  (table) => [
    index('sub_req_user_idx').on(table.userId),
    index('sub_req_status_idx').on(table.status),
  ]
);

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // 'personal' | 'business'
    name: text('name').notNull(),
    currency: text('currency').notNull().default('IDR'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('workspaces_owner_type_uidx').on(table.ownerId, table.type)]
);

export const businessProfiles = pgTable('business_profiles', {
  workspaceId: uuid('workspace_id')
    .primaryKey()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  businessName: text('business_name').notNull(),
  businessType: text('business_type').notNull().default('UMKM / Jasa'),
  address: text('address'),
  phone: text('phone'),
  invoicePrefix: text('invoice_prefix').notNull().default('INV'),
  nextInvoiceNo: integer('next_invoice_no').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: text('kind').notNull().default('bank'), // 'bank' | 'ewallet' | 'cash' | 'savings' | 'investment' | 'other'
    openingBalance: numeric('opening_balance', { precision: 19, scale: 2 }).notNull().default('0.00'),
    allowNegative: boolean('allow_negative').notNull().default(false),
    icon: text('icon').notNull().default('Wallet'),
    color: text('color').notNull().default('#C7EAF0'),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('accounts_workspace_idx').on(table.workspaceId, table.isActive)]
);

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(), // 'expense' | 'income' | 'investment'
    name: text('name').notNull(),
    icon: text('icon').notNull().default('Tag'),
    color: text('color').notNull().default('#FFD9B8'),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('categories_workspace_idx').on(table.workspaceId, table.kind)]
);

export const liabilities = pgTable(
  'liabilities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: text('kind').notNull().default('personal_debt'), // 'personal_debt' | 'loan' | 'installment' | 'owed_to_others'
    counterparty: text('counterparty').notNull(),
    principal: numeric('principal', { precision: 19, scale: 2 }).notNull(),
    dueOn: text('due_on'), // YYYY-MM-DD
    installmentAmount: numeric('installment_amount', { precision: 19, scale: 2 }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('liabilities_workspace_idx').on(table.workspaceId)]
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // 'expense' | 'income' | 'transfer' | 'investment' | 'owner_contribution' | 'owner_withdrawal'
    amount: numeric('amount', { precision: 19, scale: 2 }).notNull(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'restrict' }),
    toAccountId: uuid('to_account_id').references(() => accounts.id, { onDelete: 'restrict' }),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    liabilityId: uuid('liability_id').references(() => liabilities.id, { onDelete: 'set null' }),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
    occurredOn: text('occurred_on').notNull(), // YYYY-MM-DD in user's timezone
    description: text('description').notNull().default(''),
    notes: text('notes'),
    paymentMethod: text('payment_method'),
    reimbursementStatus: text('reimbursement_status'), // null | 'pending' | 'settled'
    settledByTransactionId: uuid('settled_by_transaction_id'),
    idempotencyKey: text('idempotency_key'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('tx_workspace_date_idx').on(table.workspaceId, table.occurredOn),
    index('tx_workspace_account_idx').on(table.workspaceId, table.accountId),
    index('tx_workspace_to_account_idx').on(table.workspaceId, table.toAccountId),
    index('tx_workspace_category_idx').on(table.workspaceId, table.categoryId),
    uniqueIndex('tx_workspace_idempotency_uidx').on(table.workspaceId, table.idempotencyKey),
  ]
);

export const receiptScans = pgTable(
  'receipt_scans',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    transactionId: uuid('transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('draft'), // 'processing' | 'draft' | 'confirmed' | 'discarded' | 'failed'
    imageSha256: text('image_sha256'),
    model: text('model'),
    extracted: jsonb('extracted'),
    warnings: jsonb('warnings'),
    confidence: numeric('confidence', { precision: 4, scale: 2 }),
    errorCode: text('error_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('receipt_scans_user_idx').on(table.userId, table.createdAt)]
);

export const budgets = pgTable(
  'budgets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    amount: numeric('amount', { precision: 19, scale: 2 }).notNull(),
    effectiveFrom: text('effective_from').notNull(), // YYYY-MM-01
    alertAtPct: smallint('alert_at_pct').notNull().default(80),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('budgets_workspace_idx').on(table.workspaceId)]
);

export const recurringRules = pgTable(
  'recurring_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    type: text('type').notNull().default('expense'),
    amount: numeric('amount', { precision: 19, scale: 2 }).notNull(),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    frequency: text('frequency').notNull().default('monthly'), // 'daily' | 'weekly' | 'monthly' | 'yearly'
    nextDueOn: text('next_due_on').notNull(), // YYYY-MM-DD
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('recurring_workspace_idx').on(table.workspaceId, table.nextDueOn)]
);

export const otherAssets = pgTable(
  'other_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    currentValue: numeric('current_value', { precision: 19, scale: 2 }).notNull(),
    asOf: text('as_of').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('other_assets_workspace_idx').on(table.workspaceId)]
);

export const investments = pgTable(
  'investments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull().default('mutual_fund'), // 'stock' | 'mutual_fund' | 'gold' | 'deposit' | 'crypto' | 'other'
    name: text('name').notNull(),
    symbol: text('symbol'),
    units: numeric('units', { precision: 24, scale: 8 }).notNull().default('1'),
    costBasis: numeric('cost_basis', { precision: 19, scale: 2 }).notNull(),
    currentValue: numeric('current_value', { precision: 19, scale: 2 }).notNull(),
    history: jsonb('history').$type<Array<{ date: string; value: string }>>().default([]),
    updatedOn: text('updated_on').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('investments_workspace_idx').on(table.workspaceId)]
);

export const financialGoals = pgTable(
  'financial_goals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    targetAmount: numeric('target_amount', { precision: 19, scale: 2 }).notNull(),
    savedAmount: numeric('saved_amount', { precision: 19, scale: 2 }).notNull().default('0.00'),
    dueOn: text('due_on'),
    achievedAt: timestamp('achieved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('goals_workspace_idx').on(table.workspaceId)]
);

export const transactionTemplates = pgTable(
  'transaction_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: text('type').notNull().default('expense'),
    amount: numeric('amount', { precision: 19, scale: 2 }).notNull(),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
    description: text('description').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('templates_workspace_idx').on(table.workspaceId)]
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sellPrice: numeric('sell_price', { precision: 19, scale: 2 }).notNull(),
    costPrice: numeric('cost_price', { precision: 19, scale: 2 }).notNull().default('0.00'),
    category: text('category').notNull().default('Produk'),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('products_workspace_idx').on(table.workspaceId)]
);

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone'),
    address: text('address'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('customers_workspace_idx').on(table.workspaceId)]
);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    paidTransactionId: uuid('paid_transaction_id').references(() => transactions.id, {
      onDelete: 'set null',
    }),
    number: text('number').notNull(),
    issuedOn: text('issued_on').notNull(),
    dueOn: text('due_on').notNull(),
    status: text('status').notNull().default('draft'), // 'draft' | 'sent' | 'paid' | 'overdue' | 'void'
    subtotal: numeric('subtotal', { precision: 19, scale: 2 }).notNull(),
    discount: numeric('discount', { precision: 19, scale: 2 }).notNull().default('0.00'),
    tax: numeric('tax', { precision: 19, scale: 2 }).notNull().default('0.00'),
    total: numeric('total', { precision: 19, scale: 2 }).notNull(),
    items: jsonb('items')
      .$type<Array<{ description: string; qty: number; unitPrice: string; lineTotal: string }>>()
      .notNull()
      .default([]),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('invoices_workspace_idx').on(table.workspaceId),
    uniqueIndex('invoices_workspace_number_uidx').on(table.workspaceId, table.number),
  ]
);

export const usageQuotas = pgTable(
  'usage_quotas',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    feature: text('feature').notNull().default('ai_daily'),
    periodStart: text('period_start').notNull(), // YYYY-MM-DD in WIB
    used: integer('used').notNull().default(0),
    limitValue: integer('limit_value').notNull().default(5),
  },
  (table) => [
    uniqueIndex('usage_quotas_user_feature_period_uidx').on(
      table.userId,
      table.feature,
      table.periodStart
    ),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id'),
    workspaceId: uuid('workspace_id'),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    details: jsonb('details'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_workspace_idx').on(table.workspaceId, table.createdAt)]
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    orderId: text('order_id').notNull().unique(),
    plan: text('plan').notNull(), // 'pro_monthly' | 'pro_yearly'
    grossAmount: integer('gross_amount').notNull(), // Integer IDR (no float)
    currency: text('currency').notNull().default('IDR'),
    status: text('status').notNull().default('pending'), // 'pending' | 'settlement' | 'deny' | 'cancel' | 'expire' | 'failure'
    provider: text('provider').notNull().default('midtrans'),
    snapToken: text('snap_token'),
    midtransTransactionId: text('midtrans_transaction_id'),
    paymentType: text('payment_type'),
    fraudStatus: text('fraud_status'),
    rawNotification: jsonb('raw_notification'),
    idempotencyKey: text('idempotency_key').unique(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payments_user_created_idx').on(table.userId, table.createdAt),
    index('payments_status_idx').on(table.status),
  ]
);

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
