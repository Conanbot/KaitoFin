export type WorkspaceType = 'personal' | 'business';
export type AccountKind = 'bank' | 'ewallet' | 'cash' | 'savings' | 'investment' | 'other';
export type CategoryKind = 'expense' | 'income' | 'investment';
export type TransactionType =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'investment'
  | 'owner_contribution'
  | 'owner_withdrawal';
export type ReimbursementStatus = 'pending' | 'settled' | null;
export type LiabilityKind = 'personal_debt' | 'loan' | 'installment' | 'owed_to_others';
export type InvestmentKind = 'stock' | 'mutual_fund' | 'gold' | 'deposit' | 'crypto' | 'other';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'void';
export type PeriodPreset = 'today' | 'week' | 'month' | 'last_month' | 'year' | 'all';

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  defaultCurrency: string;
  timezone: string;
  monthStartDay: number;
  weekStart: number;
  locale: string;
  hideAmounts: boolean;
  darkMode: boolean;
  onboardedAt: string | null;
  isAdmin: boolean;
}

export interface SubscriptionInfo {
  id?: string;
  plan: 'free' | 'pro';
  billingPeriod: 'monthly' | 'yearly' | null;
  status: 'active' | 'expired' | 'cancelled';
  startsAt: string;
  endsAt: string | null;
  source: string;
}

export interface SubscriptionRequestItem {
  id: string;
  userId?: string;
  userEmail?: string;
  code: string;
  plan: 'pro_monthly' | 'pro_yearly';
  priceQuoted: string;
  status: 'requested' | 'contacted' | 'paid' | 'activated' | 'rejected' | 'cancelled';
  note?: string | null;
  paymentRef?: string | null;
  createdAt: string;
}

export interface Workspace {
  id: string;
  type: WorkspaceType;
  name: string;
  currency: string;
}

export interface BusinessProfile {
  workspaceId: string;
  businessName: string;
  businessType: string;
  address?: string | null;
  phone?: string | null;
  invoicePrefix: string;
  nextInvoiceNo: number;
}

export interface Account {
  id: string;
  workspaceId: string;
  name: string;
  kind: AccountKind;
  openingBalance: string; // Decimal string e.g. "2500000.00"
  allowNegative: boolean;
  icon: string;
  color: string;
  description?: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface Category {
  id: string;
  workspaceId: string;
  kind: CategoryKind;
  name: string;
  icon: string;
  color: string;
  description?: string | null;
  sortOrder: number;
  archivedAt?: string | null;
}

export interface Transaction {
  id: string;
  workspaceId: string;
  type: TransactionType;
  amount: string; // Positive decimal string
  accountId: string;
  toAccountId?: string | null;
  categoryId?: string | null;
  liabilityId?: string | null;
  occurredAt: string;
  occurredOn: string; // YYYY-MM-DD
  description: string;
  notes?: string | null;
  paymentMethod?: string | null;
  reimbursementStatus?: ReimbursementStatus;
  settledByTransactionId?: string | null;
  idempotencyKey?: string | null;
  deletedAt?: string | null;
}

export interface Budget {
  id: string;
  workspaceId: string;
  categoryId: string;
  amount: string;
  effectiveFrom: string;
  alertAtPct: number;
}

export interface RecurringRule {
  id: string;
  workspaceId: string;
  title: string;
  type: 'expense' | 'income';
  amount: string;
  categoryId?: string | null;
  accountId?: string | null;
  frequency: RecurringFrequency;
  nextDueOn: string; // YYYY-MM-DD
  isActive: boolean;
}

export interface Liability {
  id: string;
  workspaceId: string;
  name: string;
  kind: LiabilityKind;
  counterparty: string;
  principal: string;
  dueOn?: string | null;
  installmentAmount?: string | null;
  closedAt?: string | null;
}

export interface OtherAsset {
  id: string;
  workspaceId: string;
  name: string;
  currentValue: string;
  asOf: string;
}

export interface Investment {
  id: string;
  workspaceId: string;
  kind: InvestmentKind;
  name: string;
  symbol?: string | null;
  units: string;
  costBasis: string;
  currentValue: string;
  history: Array<{ date: string; value: string }>;
  updatedOn: string;
}

export interface FinancialGoal {
  id: string;
  workspaceId: string;
  name: string;
  targetAmount: string;
  savedAmount: string;
  dueOn?: string | null;
  achievedAt?: string | null;
}

export interface TransactionTemplate {
  id: string;
  workspaceId: string;
  name: string;
  type: 'expense' | 'income';
  amount: string;
  categoryId?: string | null;
  accountId?: string | null;
  description: string;
}

export interface Product {
  id: string;
  workspaceId: string;
  name: string;
  sellPrice: string;
  costPrice: string;
  category: string;
  description?: string | null;
  isActive: boolean;
}

export interface Customer {
  id: string;
  workspaceId: string;
  name: string;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
}

export interface InvoiceItem {
  description: string;
  qty: number;
  unitPrice: string;
  lineTotal: string;
}

export interface Invoice {
  id: string;
  workspaceId: string;
  customerId: string;
  paidTransactionId?: string | null;
  number: string;
  issuedOn: string;
  dueOn: string;
  status: InvoiceStatus;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  items: InvoiceItem[];
  notes?: string | null;
}

export interface AiQuotaState {
  used: number;
  limit: number;
  unlimited: boolean;
  resetsAt: string;
}

export interface AppSettingsMap {
  plan_prices: { pro_monthly: number; pro_yearly: number };
  admin_whatsapp: string;
  wa_message_template: string;
  free_ai_daily_limit: number;
  midtrans_enabled: boolean;
}

export interface ReceiptItemExtracted {
  name: string;
  quantity: number | null;
  unit_price: number | null;
  line_total: number | null;
}

export interface ReceiptExtracted {
  is_receipt: boolean;
  merchant_name: string | null;
  transaction_date: string | null;
  transaction_time: string | null;
  receipt_number: string | null;
  items: ReceiptItemExtracted[];
  subtotal: number | null;
  tax: number | null;
  discount: number | null;
  total: number | null;
  payment_method: string | null;
  suggested_category_name: string | null;
  confidence: number;
  field_issues: string[];
}

export interface NlDraft {
  type: 'expense' | 'income' | 'transfer';
  amount: number;
  description: string;
  account_name: string | null;
  to_account_name: string | null;
  category_name: string | null;
  occurred_on: string;
  confidence: number;
  source: 'local' | 'gemini';
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  plan: 'pro_monthly' | 'pro_yearly';
  grossAmount: number;
  currency: string;
  status: 'pending' | 'settlement' | 'deny' | 'cancel' | 'expire' | 'failure';
  provider: string;
  paymentType?: string | null;
  paidAt?: string | null;
  createdAt: string;
}

export interface KaitoFinState {
  mode: 'cloud';
  profile: UserProfile;
  subscription: SubscriptionInfo;
  subscriptionRequests: SubscriptionRequestItem[];
  workspaces: Workspace[];
  activeWorkspaceId: string;
  businessProfile: BusinessProfile | null;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringRules: RecurringRule[];
  liabilities: Liability[];
  otherAssets: OtherAsset[];
  investments: Investment[];
  goals: FinancialGoal[];
  templates: TransactionTemplate[];
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  aiQuota: AiQuotaState;
  appSettings: AppSettingsMap;
}
