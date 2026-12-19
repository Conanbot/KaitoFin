import { z } from 'zod';
import type { ReceiptExtracted, Transaction } from './types';
import { parseMoneyToCents } from './finance';

export const receiptExtractedSchema = z.object({
  is_receipt: z.boolean(),
  merchant_name: z.string().nullable().optional().default(null),
  transaction_date: z.string().nullable().optional().default(null),
  transaction_time: z.string().nullable().optional().default(null),
  receipt_number: z.string().nullable().optional().default(null),
  items: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.number().nullable().optional().default(null),
        unit_price: z.number().nullable().optional().default(null),
        line_total: z.number().nullable().optional().default(null),
      })
    )
    .optional()
    .default([]),
  subtotal: z.number().nullable().optional().default(null),
  tax: z.number().nullable().optional().default(null),
  discount: z.number().nullable().optional().default(null),
  total: z.number().nullable().optional().default(null),
  payment_method: z.string().nullable().optional().default(null),
  suggested_category_name: z.string().nullable().optional().default(null),
  confidence: z.number().min(0).max(1).default(0.5),
  field_issues: z.array(z.string()).optional().default([]),
});

export interface ReceiptValidationResult {
  valid: boolean;
  warnings: string[];
  normalized: ReceiptExtracted;
  duplicateCandidate: { id: string; description: string; occurredOn: string; amount: string } | null;
}

/**
 * 8-step backend receipt extraction validation per PRD Section 21.
 * Warnings never block manual editing & saving.
 */
export function validateExtractedReceipt(
  raw: unknown,
  todayStr: string,
  existingTransactions: Transaction[] = [],
  maxReasonableAmount = 100_000_000
): ReceiptValidationResult {
  const parsed = receiptExtractedSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      warnings: ['INVALID_SCHEMA'],
      normalized: {
        is_receipt: false,
        merchant_name: null,
        transaction_date: todayStr,
        transaction_time: null,
        receipt_number: null,
        items: [],
        subtotal: null,
        tax: null,
        discount: null,
        total: null,
        payment_method: null,
        suggested_category_name: null,
        confidence: 0,
        field_issues: ['schema_mismatch'],
      },
      duplicateCandidate: null,
    };
  }

  const data = { ...parsed.data };
  const warnings: string[] = [];

  // Step 2: Check is_receipt
  if (!data.is_receipt) {
    warnings.push('NOT_A_RECEIPT');
  }

  // Step 3: Reasonable amount bounds
  if (data.total !== null && (data.total < 0 || data.total > maxReasonableAmount)) {
    warnings.push('AMOUNT_SUSPICIOUS');
  }

  // Step 4: Sum of items ~= subtotal (tolerance Rp1)
  if (data.items.length > 0 && data.subtotal !== null) {
    const itemSum = data.items.reduce((acc, item) => acc + (item.line_total ?? 0), 0);
    if (itemSum > 0 && Math.abs(itemSum - data.subtotal) > 1) {
      warnings.push('ITEMS_TOTAL_MISMATCH');
    }
  }

  // Step 5: subtotal + tax - discount ~= total (tolerance Rp1)
  if (data.subtotal !== null && data.total !== null) {
    const computed = data.subtotal + (data.tax ?? 0) - (data.discount ?? 0);
    if (Math.abs(computed - data.total) > 1) {
      warnings.push('TOTAL_MISMATCH');
    }
  }

  // Step 6: Date sanity (<= today + 1 day, >= 5 years ago)
  if (data.transaction_date) {
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRe.test(data.transaction_date)) {
      warnings.push('DATE_SUSPICIOUS');
      data.transaction_date = todayStr;
    } else {
      const txDt = new Date(`${data.transaction_date}T00:00:00Z`).getTime();
      const todayDt = new Date(`${todayStr}T00:00:00Z`).getTime();
      const oneDayMs = 86_400_000;
      const fiveYearsMs = 5 * 365 * oneDayMs;
      if (Number.isNaN(txDt) || txDt > todayDt + oneDayMs || txDt < todayDt - fiveYearsMs) {
        warnings.push('DATE_SUSPICIOUS');
        data.transaction_date = todayStr;
      }
    }
  } else {
    data.transaction_date = todayStr;
  }

  // Step 7: Confidence check (< 0.6)
  if (data.confidence < 0.6) {
    warnings.push('LOW_CONFIDENCE');
  }

  // Step 8: Duplicate detection (normalized merchant + total + date)
  let duplicateCandidate: ReceiptValidationResult['duplicateCandidate'] = null;
  if (data.merchant_name && data.total !== null && data.transaction_date) {
    const normMerchant = data.merchant_name.toLowerCase().trim();
    const targetCents = Math.round(data.total * 100);
    const match = existingTransactions.find(
      (tx) =>
        !tx.deletedAt &&
        tx.occurredOn === data.transaction_date &&
        parseMoneyToCents(tx.amount) === targetCents &&
        tx.description.toLowerCase().includes(normMerchant)
    );
    if (match) {
      duplicateCandidate = {
        id: match.id,
        description: match.description,
        occurredOn: match.occurredOn,
        amount: match.amount,
      };
      warnings.push('DUPLICATE_SUSPECTED');
    }
  }

  return {
    valid: true,
    warnings,
    normalized: data,
    duplicateCandidate,
  };
}
