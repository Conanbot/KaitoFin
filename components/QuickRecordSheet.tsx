'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bookmark,
  Camera,
  Check,
  Delete,
  Loader2,
  MessageSquareText,
  Pencil,
  Plus,
  RefreshCw,
  ScanLine,
  Sparkles,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useKaitoFin } from './KaitoFinProvider';
import { DynamicIcon } from './icons';
import {
  centsToDecimal,
  evaluateNumpadExpression,
  formatMoney,
  parseMoneyToCents,
} from '@/lib/finance';
import { getTodayJakarta } from '@/lib/seed-data';
import { authFetch } from '@/src/lib/firebase';
import type { NlDraft, ReceiptExtracted, TransactionType } from '@/lib/types';

const AI_BUSY_FALLBACK_MESSAGE =
  'AI sedang sibuk. Transaksimu belum disimpan. Silakan coba lagi atau lanjutkan dengan input manual.';

function extractDraftAmountFromText(text: string): string {
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k)?\b/i);
  if (!match) return '';
  const raw = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(raw) || raw <= 0) return '';
  const unit = (match[2] || '').toLowerCase();
  if (unit === 'jt' || unit === 'juta') return String(Math.round(raw * 1_000_000));
  if (unit === 'rb' || unit === 'ribu' || unit === 'k') return String(Math.round(raw * 1_000));
  return String(Math.round(raw));
}

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas tidak tersedia'));
        return;
      }
      // Drawing onto canvas strips EXIF location metadata
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
      const base64 = dataUrl.split(',')[1] || '';
      resolve({ base64, mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal membaca file gambar'));
    };
    img.src = url;
  });
}

export function QuickRecordSheet() {
  const { recordSheetOpen, recordPreset } = useKaitoFin();
  if (!recordSheetOpen) return null;
  const formKey = `${recordPreset?.editTransaction?.id || 'new'}-${recordPreset?.mode || 'manual'}-${recordPreset?.type || 'expense'}-${recordPreset?.amount || ''}-${recordPreset?.liabilityId || ''}-${recordPreset?.categoryId || ''}`;
  return <QuickRecordSheetInner key={formKey} />;
}

function QuickRecordSheetInner() {
  const {
    state,
    recordPreset,
    closeRecordSheet,
    setActiveView,
    addTransaction,
    updateTransaction,
    addCategory,
    activeWorkspaceType,
    incrementLocalAiQuota,
    showToast,
  } = useKaitoFin();

  const editTx = recordPreset?.editTransaction || null;
  const isEditMode = Boolean(editTx);

  const wsId = state.activeWorkspaceId;
  const wsAccounts = useMemo(
    () => state.accounts.filter((a) => a.workspaceId === wsId && a.isActive),
    [state.accounts, wsId]
  );
  const wsCategories = useMemo(
    () => state.categories.filter((c) => c.workspaceId === wsId && !c.archivedAt),
    [state.categories, wsId]
  );
  const wsTemplates = useMemo(
    () => state.templates.filter((t) => t.workspaceId === wsId),
    [state.templates, wsId]
  );

  const initialType: TransactionType = editTx?.type || recordPreset?.type || 'expense';
  const defaultAcc = editTx?.accountId || recordPreset?.accountId || wsAccounts[0]?.id || '';
  const secondAcc =
    editTx?.toAccountId || recordPreset?.toAccountId || wsAccounts[1]?.id || wsAccounts[0]?.id || '';
  const matchingInitialCats = wsCategories.filter((c) =>
    initialType === 'income' || initialType === 'owner_contribution'
      ? c.kind === 'income'
      : initialType === 'investment'
        ? c.kind === 'investment'
        : c.kind === 'expense'
  );
  const defaultCat = editTx?.categoryId ?? recordPreset?.categoryId ?? matchingInitialCats[0]?.id ?? '';

  const [mode, setMode] = useState<'manual' | 'scan' | 'nl'>(() =>
    isEditMode ? 'manual' : recordPreset?.mode || 'manual'
  );
  const [txType, setTxType] = useState<TransactionType>(() => initialType);
  const [expr, setExpr] = useState(() => {
    const amt = editTx?.amount || recordPreset?.amount;
    return amt ? String(Math.round(parseMoneyToCents(amt) / 100)) : '';
  });
  const [categoryId, setCategoryId] = useState<string>(() => defaultCat);
  const [accountId, setAccountId] = useState<string>(() => defaultAcc);
  const [toAccountId, setToAccountId] = useState<string>(() => secondAcc);
  const [liabilityId] = useState<string | null>(() => editTx?.liabilityId ?? recordPreset?.liabilityId ?? null);
  const [occurredOn, setOccurredOn] = useState<string>(
    () => editTx?.occurredOn || recordPreset?.occurredOn || getTodayJakarta()
  );
  const [description, setDescription] = useState(() => editTx?.description || recordPreset?.description || '');
  const [notes, setNotes] = useState(() => editTx?.notes || '');
  const [reimburse, setReimburse] = useState(() => editTx?.reimbursementStatus === 'pending');
  const [confirmingEdit, setConfirmingEdit] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Inline quick category creation
  const [showInlineCat, setShowInlineCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  // NL State (preserved on AI failure)
  const [nlText, setNlText] = useState('');
  const [nlLoading, setNlLoading] = useState(false);
  const [nlDrafts, setNlDrafts] = useState<NlDraft[]>([]);
  const [nlError, setNlError] = useState<{ message: string; retryable: boolean } | null>(null);

  // Receipt Scan State (file preserved for retry on AI failure)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lastScanFile, setLastScanFile] = useState<File | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanDraft, setScanDraft] = useState<{
    extracted: ReceiptExtracted;
    warnings: string[];
  } | null>(null);
  const [scanMerchant, setScanMerchant] = useState('');
  const [scanAmount, setScanAmount] = useState('');
  const [scanDate, setScanDate] = useState(() => getTodayJakarta());
  const [scanCatId, setScanCatId] = useState(() => defaultCat);
  const [scanAccId, setScanAccId] = useState(() => defaultAcc);

  const filteredCategories = wsCategories.filter((c) =>
    txType === 'income' || txType === 'owner_contribution'
      ? c.kind === 'income'
      : txType === 'investment'
        ? c.kind === 'investment'
        : c.kind === 'expense'
  );

  const computedAmount = evaluateNumpadExpression(expr);

  const handleNumpadKey = (key: string) => {
    setErrorMsg(null);
    if (key === 'C') {
      setExpr('');
      return;
    }
    if (key === 'BS') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '+' || key === '-') {
      if (!expr || /[+-]$/.test(expr)) return;
      setExpr((prev) => prev + key);
      return;
    }
    if (expr.length >= 16) return;
    setExpr((prev) => prev + key);
  };

  const handleCreateInlineCategory = async () => {
    const trimmed = inlineCatName.trim();
    if (!trimmed || creatingCat) return;
    setCreatingCat(true);
    try {
      const kind =
        txType === 'income' || txType === 'owner_contribution'
          ? 'income'
          : txType === 'investment'
            ? 'investment'
            : 'expense';
      const created = await addCategory({
        kind,
        name: trimmed,
        icon: kind === 'investment' ? 'TrendingUp' : 'Tag',
        color: kind === 'income' || kind === 'investment' ? '#CDEEDD' : '#FFD9B8',
      });
      if (created?.id) {
        setCategoryId(created.id);
      }
      setInlineCatName('');
      setShowInlineCat(false);
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSaveManual = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    const finalAmount = evaluateNumpadExpression(expr);
    if (finalAmount <= 0) {
      setErrorMsg('Masukkan nominal lebih dari Rp0.');
      return;
    }
    if (!accountId) {
      setErrorMsg('Buat atau pilih rekening sumber terlebih dahulu.');
      return;
    }
    if (txType === 'transfer' && (!toAccountId || toAccountId === accountId)) {
      setErrorMsg('Pilih rekening tujuan yang berbeda.');
      return;
    }

    if (isEditMode && editTx && !confirmingEdit) {
      setConfirmingEdit(true);
      return;
    }

    setSaving(true);
    const catName = wsCategories.find((c) => c.id === categoryId)?.name || 'Transaksi';
    const payload = {
      type: txType,
      amount: centsToDecimal(Math.round(finalAmount * 100)),
      accountId,
      toAccountId: txType === 'transfer' ? toAccountId : null,
      categoryId: txType === 'transfer' ? null : categoryId || null,
      liabilityId,
      occurredOn,
      description:
        description.trim() ||
        (txType === 'transfer'
          ? `Transfer ke ${wsAccounts.find((a) => a.id === toAccountId)?.name || 'Rekening'}`
          : txType === 'investment'
            ? `Investasi ${catName}`
            : catName),
      notes: notes.trim() || null,
      reimbursementStatus:
        txType === 'expense'
          ? reimburse
            ? ('pending' as const)
            : editTx?.reimbursementStatus === 'settled'
              ? ('settled' as const)
              : null
          : null,
    };

    const res =
      isEditMode && editTx
        ? await updateTransaction(editTx.id, payload)
        : await addTransaction(payload);

    setSaving(false);

    if (!res.ok) {
      setConfirmingEdit(false);
      setErrorMsg(res.error || 'Gagal menyimpan transaksi.');
      return;
    }
    closeRecordSheet();
  };

  const handleContinueManualFromNl = () => {
    if (nlText.trim()) {
      setDescription(nlText.trim());
      const guessedAmt = extractDraftAmountFromText(nlText);
      if (guessedAmt && !expr) {
        setExpr(guessedAmt);
      }
    }
    setMode('manual');
  };

  const handleContinueManualFromScan = () => {
    if (scanMerchant.trim()) setDescription(scanMerchant.trim());
    if (scanAmount.trim()) setExpr(scanAmount.replace(/[^0-9]/g, ''));
    if (scanDate) setOccurredOn(scanDate);
    if (scanAccId) setAccountId(scanAccId);
    if (scanCatId) setCategoryId(scanCatId);
    setMode('manual');
  };

  const handleParseNl = async (customText?: string) => {
    const query = (customText ?? nlText).trim();
    if (query.length < 3) {
      setNlError({
        message: 'Tulis kalimat transaksi minimal 3 karakter, misal: "Beli makan 25rb pakai SeaBank".',
        retryable: false,
      });
      return;
    }
    setNlLoading(true);
    setNlError(null);
    try {
      const res = await authFetch('/api/v1/ai/nl-parse', {
        method: 'POST',
        body: JSON.stringify({
          text: query,
          accountNames: wsAccounts.map((a) => a.name),
          categoryNames: wsCategories.map((c) => c.name),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNlError({
          message: json?.error?.message || AI_BUSY_FALLBACK_MESSAGE,
          retryable: json?.error?.retryable !== false,
        });
        return;
      }
      const drafts: NlDraft[] = json?.data?.drafts || [];
      if (drafts.length === 0) {
        setNlError({
          message:
            'Nominal tidak ditemukan. Transaksimu belum disimpan. Coba sertakan angka (mis. "25rb") atau lanjutkan dengan input manual.',
          retryable: true,
        });
      } else {
        setNlDrafts(drafts);
        if (json?.data?.usedAiQuota) {
          incrementLocalAiQuota();
        }
      }
    } catch {
      setNlError({
        message: AI_BUSY_FALLBACK_MESSAGE,
        retryable: true,
      });
    } finally {
      setNlLoading(false);
    }
  };

  const handleConfirmNlDraft = async (draft: NlDraft) => {
    if (wsAccounts.length === 0) {
      setNlError({
        message: 'Kamu belum memiliki rekening. Buat rekening terlebih dahulu sebelum menyimpan transaksi.',
        retryable: false,
      });
      return;
    }
    const acc =
      wsAccounts.find((a) => a.name.toLowerCase() === (draft.account_name || '').toLowerCase()) ||
      wsAccounts[0];
    const toAcc =
      wsAccounts.find((a) => a.name.toLowerCase() === (draft.to_account_name || '').toLowerCase()) ||
      wsAccounts.find((a) => a.id !== acc?.id) ||
      wsAccounts[0];
    const cat =
      wsCategories.find((c) => c.name.toLowerCase() === (draft.category_name || '').toLowerCase()) ||
      wsCategories.find((c) => c.kind === (draft.type === 'income' ? 'income' : 'expense'));

    const res = await addTransaction({
      type: draft.type,
      amount: centsToDecimal(Math.round(draft.amount * 100)),
      accountId: acc?.id || '',
      toAccountId: draft.type === 'transfer' ? toAcc?.id || null : null,
      categoryId: draft.type === 'transfer' ? null : cat?.id || null,
      occurredOn: draft.occurred_on || getTodayJakarta(),
      description: draft.description,
    });
    if (!res.ok) {
      setNlError({ message: res.error || 'Gagal menyimpan draft.', retryable: false });
      return;
    }
    closeRecordSheet();
  };

  const handleReceiptFile = async (file: File) => {
    setLastScanFile(file);
    setScanError(null);
    setScanDraft(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setScanError({ message: 'Format harus JPG, PNG, atau WebP.', retryable: false });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setScanError({
        message: 'Ukuran foto terlalu besar (maks 10 MB sebelum kompresi).',
        retryable: false,
      });
      return;
    }
    if (!state.aiQuota.unlimited && state.aiQuota.used >= state.aiQuota.limit) {
      setScanError({
        message: `Kuota AI harian habis (${state.aiQuota.used}/${state.aiQuota.limit}). Transaksimu belum disimpan. Silakan lanjutkan dengan input manual.`,
        retryable: false,
      });
      return;
    }

    setScanPreviewUrl(URL.createObjectURL(file));
    setScanLoading(true);
    try {
      const { base64, mimeType } = await compressImageToBase64(file);
      const res = await authFetch('/api/v1/ai/receipt', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          categoryNames: wsCategories.filter((c) => c.kind === 'expense').map((c) => c.name),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setScanError({
          message: json?.error?.message || AI_BUSY_FALLBACK_MESSAGE,
          retryable: json?.error?.retryable !== false,
        });
        return;
      }
      const extracted: ReceiptExtracted = json.data.extracted;
      const warnings: string[] = json.data.warnings || [];
      setScanDraft({ extracted, warnings });
      setScanMerchant(extracted.merchant_name || '');
      setScanAmount(extracted.total ? String(Math.round(extracted.total)) : '');
      setScanDate(extracted.transaction_date || getTodayJakarta());
      const matchedCat =
        wsCategories.find(
          (c) => c.name.toLowerCase() === (extracted.suggested_category_name || '').toLowerCase()
        ) || wsCategories.find((c) => c.kind === 'expense');
      setScanCatId(matchedCat?.id || '');
      setScanAccId(wsAccounts[0]?.id || '');
      incrementLocalAiQuota();
    } catch {
      setScanError({
        message: AI_BUSY_FALLBACK_MESSAGE,
        retryable: true,
      });
    } finally {
      setScanLoading(false);
    }
  };

  const handleConfirmScan = async () => {
    const amountNum = Number(scanAmount.replace(/[^0-9]/g, ''));
    if (!amountNum || amountNum <= 0) {
      setScanError({ message: 'Nominal struk harus lebih dari Rp0.', retryable: false });
      return;
    }
    if (!scanAccId) {
      setScanError({ message: 'Pilih rekening terlebih dahulu sebelum menyimpan.', retryable: false });
      return;
    }
    const res = await addTransaction({
      type: 'expense',
      amount: centsToDecimal(amountNum * 100),
      accountId: scanAccId,
      categoryId: scanCatId || null,
      occurredOn: scanDate,
      description: scanMerchant.trim() || 'Belanja (Scan Struk)',
      notes: scanDraft?.extracted.items?.length
        ? `Item struk: ${scanDraft.extracted.items.map((i) => i.name).join(', ')}`
        : undefined,
      paymentMethod: scanDraft?.extracted.payment_method || undefined,
    });
    if (!res.ok) {
      setScanError({ message: res.error || 'Gagal menyimpan transaksi struk.', retryable: false });
      return;
    }
    showToast('Draft struk dikonfirmasi & tersimpan.');
    closeRecordSheet();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditMode ? 'Edit Transaksi KaitoFin' : 'Catat Transaksi KaitoFin'}
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#FFFAF0] shadow-2xl sm:rounded-3xl dark:bg-[#2A2520]">
        {/* Drag Handle (Mobile) */}
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[#D7C8B2] sm:hidden dark:bg-[#494037]" />

        {/* Header + Mode Switcher */}
        <div className="flex items-center justify-between gap-3 border-b border-[#EDE1CE] px-5 py-3.5 dark:border-[#3A322A]">
          {isEditMode ? (
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1F8A8A]/15 text-[#146E6E] dark:text-[#5CD6D6]">
                <Pencil className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                  Edit Transaksi
                </h2>
                <p className="text-[11px] font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                  Saldo rekening akan dihitung ulang secara otomatis
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F3E9D8] p-1 dark:bg-[#1E1A16]">
              <button
                type="button"
                onClick={() => setMode('manual')}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'manual'
                    ? 'bg-[#FFFAF0] text-[#146E6E] shadow-xs dark:bg-[#2A2520] dark:text-[#5CD6D6]'
                    : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                Catat Cepat
              </button>
              <button
                type="button"
                onClick={() => setMode('scan')}
                className={`flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'scan'
                    ? 'bg-[#FFFAF0] text-[#146E6E] shadow-xs dark:bg-[#2A2520] dark:text-[#5CD6D6]'
                    : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                <ScanLine className="h-3.5 w-3.5" />
                Scan Struk
              </button>
              <button
                type="button"
                onClick={() => setMode('nl')}
                className={`flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'nl'
                    ? 'bg-[#FFFAF0] text-[#146E6E] shadow-xs dark:bg-[#2A2520] dark:text-[#5CD6D6]'
                    : 'text-[#5E5247] dark:text-[#C7BCAE]'
                }`}
              >
                <MessageSquareText className="h-3.5 w-3.5" />
                Ketik Bebas
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={closeRecordSheet}
            aria-label="Tutup jendela catat transaksi"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#5E5247] hover:bg-[#F3E9D8] dark:text-[#C7BCAE] dark:hover:bg-[#38312A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {wsAccounts.length === 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5C675] bg-[#FFF7DC] p-3.5 dark:border-[#634E18] dark:bg-[#332A15]">
              <div className="flex items-center gap-2.5">
                <Wallet className="h-5 w-5 shrink-0 text-[#8A5A00] dark:text-[#FFE9A8]" />
                <p className="text-xs font-semibold text-[#5C3D00] dark:text-[#FFE9A8]">
                  Belum ada rekening. Tambahkan minimal 1 rekening sebelum mencatat transaksi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  closeRecordSheet();
                  setActiveView('assets');
                }}
                className="rounded-xl bg-[#1F8A8A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#176E6E]"
              >
                Tambah Rekening
              </button>
            </div>
          )}

          {mode === 'manual' && (
            <form onSubmit={handleSaveManual} className="space-y-4">
              {/* Transaction Type Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  activeWorkspaceType === 'business'
                    ? ([
                        { id: 'expense', label: 'Pengeluaran' },
                        { id: 'income', label: 'Pemasukan' },
                        { id: 'transfer', label: 'Transfer' },
                        { id: 'owner_contribution', label: 'Setor Modal' },
                        { id: 'owner_withdrawal', label: 'Prive' },
                      ] as Array<{ id: TransactionType; label: string }>)
                    : ([
                        { id: 'expense', label: 'Uang Keluar' },
                        { id: 'income', label: 'Uang Masuk' },
                        { id: 'investment', label: 'Investasi' },
                        { id: 'transfer', label: 'Transfer' },
                      ] as Array<{ id: TransactionType; label: string }>)
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setTxType(tab.id);
                      setErrorMsg(null);
                      setConfirmingEdit(false);
                      const nextCats = wsCategories.filter((c) =>
                        tab.id === 'income' || tab.id === 'owner_contribution'
                          ? c.kind === 'income'
                          : tab.id === 'investment'
                            ? c.kind === 'investment'
                            : c.kind === 'expense'
                      );
                      setCategoryId(nextCats[0]?.id || '');
                    }}
                    className={`flex-1 min-h-[40px] rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      txType === tab.id
                        ? tab.id === 'expense' || tab.id === 'owner_withdrawal'
                          ? 'bg-[#B43D36] text-white'
                          : tab.id === 'income' || tab.id === 'owner_contribution'
                            ? 'bg-[#237A4B] text-white'
                            : tab.id === 'investment'
                              ? 'bg-[#177373] text-white'
                              : 'bg-[#355585] text-white'
                        : 'bg-[#F3E9D8] text-[#4A4036] dark:bg-[#1E1A16] dark:text-[#C7BCAE]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Bookmarks Quick Fill */}
              {!isEditMode && wsTemplates.length > 0 && txType !== 'transfer' && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <Bookmark className="h-3.5 w-3.5 shrink-0 text-[#5E5247]" />
                  {wsTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setTxType(tpl.type);
                        setExpr(String(Math.round(parseMoneyToCents(tpl.amount) / 100)));
                        setDescription(tpl.description);
                        if (tpl.categoryId) setCategoryId(tpl.categoryId);
                        if (tpl.accountId) setAccountId(tpl.accountId);
                      }}
                      className="shrink-0 rounded-full border border-[#DFD2BE] bg-white px-3 py-1 text-xs font-semibold text-[#3A322B] hover:border-[#1F8A8A] dark:border-[#3E362E] dark:bg-[#221E1A] dark:text-[#EDE2D4]"
                    >
                      {tpl.name} · {formatMoney(tpl.amount, { compact: true })}
                    </button>
                  ))}
                </div>
              )}

              {/* Category Grid OR Transfer Account Selector */}
              {txType === 'transfer' ? (
                <div className="grid grid-cols-1 gap-3 rounded-2xl bg-[#F3E9D8]/70 p-3.5 sm:grid-cols-2 dark:bg-[#1E1A16]">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                      Dari Rekening
                    </label>
                    <select
                      aria-label="Rekening sumber transfer"
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm font-medium text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                    >
                      {wsAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                      Ke Rekening
                    </label>
                    <select
                      aria-label="Rekening tujuan transfer"
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                      className="h-11 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm font-medium text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                    >
                      {wsAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="sm:col-span-2 flex items-center gap-1.5 text-xs font-medium text-[#355585] dark:text-[#9FC0F2]">
                    <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
                    Transfer tidak dihitung sebagai pemasukan atau pengeluaran di laporan.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                      Pilih Kategori
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowInlineCat((s) => !s)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#146E6E] hover:underline dark:text-[#5CD6D6]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Kategori Baru
                    </button>
                  </div>

                  {showInlineCat && (
                    <div className="mb-2.5 flex gap-2">
                      <input
                        type="text"
                        placeholder="Nama kategori baru (mis. Makanan)"
                        value={inlineCatName}
                        onChange={(e) => setInlineCatName(e.target.value)}
                        className="h-9 flex-1 rounded-xl border border-[#DFD2BE] bg-white px-3 text-xs font-medium text-[#2A231D] placeholder:text-[#6E6053] dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6]"
                      />
                      <button
                        type="button"
                        disabled={creatingCat || !inlineCatName.trim()}
                        onClick={handleCreateInlineCategory}
                        className="h-9 rounded-xl bg-[#1F8A8A] px-3 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {creatingCat ? '...' : 'Tambah'}
                      </button>
                    </div>
                  )}

                  {filteredCategories.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#D8C9B2] p-3 text-xs font-medium text-[#5E5247] dark:border-[#463D34] dark:text-[#C7BCAE]">
                      Belum ada kategori. Klik &ldquo;+ Kategori Baru&rdquo; di atas atau biarkan kosong (Umum).
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 max-h-40 overflow-y-auto pr-1">
                      {filteredCategories.map((cat) => {
                        const selected = categoryId === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategoryId(selected ? '' : cat.id)}
                            className={`flex items-center gap-2 rounded-2xl border p-2.5 text-left transition-all ${
                              selected
                                ? 'border-[#1F8A8A] bg-[#1F8A8A]/12 ring-1 ring-[#1F8A8A] dark:bg-[#4FC3C3]/15'
                                : 'border-[#EDE1CE] bg-white/80 hover:border-[#CBBBA4] dark:border-[#3A322A] dark:bg-[#221E1A]'
                            }`}
                          >
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#2A231D]"
                              style={{ backgroundColor: cat.color }}
                            >
                              <DynamicIcon name={cat.icon} className="h-4 w-4" />
                            </span>
                            <span className="truncate text-xs font-semibold text-[#2A231D] dark:text-[#F5EFE6]">
                              {cat.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Amount Display + Remark */}
              <div className="rounded-2xl border border-[#DFD2BE] bg-white p-3.5 dark:border-[#3E362E] dark:bg-[#1E1A16]">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="quick-amount-input" className="text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                    Nominal (Rp)
                  </label>
                  {/[+-]/.test(expr) && (
                    <span className="font-mono text-xs font-semibold text-[#146E6E] tabular-nums dark:text-[#5CD6D6]">
                      = {formatMoney(centsToDecimal(Math.round(computedAmount * 100)))}
                    </span>
                  )}
                </div>
                <input
                  id="quick-amount-input"
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={expr}
                  onChange={(e) => {
                    setErrorMsg(null);
                    setExpr(e.target.value.replace(/[^0-9+\-]/g, ''));
                  }}
                  className="mt-1 w-full bg-transparent font-mono text-3xl font-bold text-[#2A231D] tabular-nums placeholder:text-[#8E7F70] focus:outline-none dark:text-[#F5EFE6] dark:placeholder:text-[#8E8174]"
                />
                <input
                  type="text"
                  aria-label="Catatan atau deskripsi transaksi"
                  placeholder="Deskripsi singkat (mis. Ayam geprek, Kopi pagi...)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-2 w-full border-t border-[#F0E6D6] pt-2 text-sm text-[#2A231D] placeholder:text-[#66594C] focus:outline-none dark:border-[#342E28] dark:text-[#F5EFE6] dark:placeholder:text-[#ABA093]"
                />
                <input
                  type="text"
                  aria-label="Catatan tambahan opsional"
                  placeholder="Catatan tambahan (opsional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-2 w-full border-t border-[#F0E6D6] pt-2 text-xs text-[#4A4036] placeholder:text-[#66594C] focus:outline-none dark:border-[#342E28] dark:text-[#D4C9BC] dark:placeholder:text-[#ABA093]"
                />
              </div>

              {/* Account, Date, Reimburse Chips */}
              <div className="flex flex-wrap items-center gap-2">
                {txType !== 'transfer' && (
                  <select
                    aria-label="Pilih rekening"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="h-10 rounded-full border border-[#DFD2BE] bg-[#FFFAF0] px-3.5 text-xs font-semibold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#221E1A] dark:text-[#F5EFE6]"
                  >
                    {wsAccounts.length === 0 && <option value="">Belum ada rekening</option>}
                    {wsAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="date"
                  aria-label="Tanggal transaksi"
                  value={occurredOn}
                  onChange={(e) => setOccurredOn(e.target.value)}
                  className="h-10 rounded-full border border-[#DFD2BE] bg-[#FFFAF0] px-3.5 text-xs font-semibold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#221E1A] dark:text-[#F5EFE6]"
                />

                {txType === 'expense' && activeWorkspaceType === 'personal' && (
                  <label className="flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#DFD2BE] bg-[#FFFAF0] px-3.5 text-xs font-semibold text-[#4A4036] dark:border-[#3E362E] dark:bg-[#221E1A] dark:text-[#D4C9BC]">
                    <input
                      type="checkbox"
                      checked={reimburse}
                      onChange={(e) => setReimburse(e.target.checked)}
                      className="rounded accent-[#1F8A8A]"
                    />
                    Reimburse
                  </label>
                )}
              </div>

              {/* Error Banner */}
              {errorMsg && (
                <p
                  role="alert"
                  className="rounded-xl bg-[#B43D36]/12 px-3 py-2 text-xs font-semibold text-[#9F2D27] dark:text-[#F48A84]"
                >
                  {errorMsg}
                </p>
              )}

              {/* Inline Edit Confirmation Card */}
              {isEditMode && confirmingEdit && (
                <div className="space-y-2.5 rounded-2xl border border-[#177373]/40 bg-[#E6F4F6] p-4 text-xs dark:border-[#4FC3C3]/40 dark:bg-[#192C30]">
                  <p className="font-bold text-[#143D3F] dark:text-[#E5F7F7]">
                    Konfirmasi Perubahan Transaksi
                  </p>
                  <p className="text-[#2A5456] dark:text-[#B9E2E2]">
                    Jenis: <strong>{txType}</strong> · Nominal:{' '}
                    <strong className="font-mono">
                      {formatMoney(centsToDecimal(Math.round(computedAmount * 100)))}
                    </strong>{' '}
                    · Tanggal: <strong className="font-mono">{occurredOn}</strong>
                  </p>
                  <p className="text-[#2A5456] dark:text-[#B9E2E2]">
                    Saldo rekening asal{txType === 'transfer' ? ' dan tujuan' : ''} serta statistik
                    dashboard akan diperbarui secara atomik.
                  </p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmingEdit(false)}
                      className="h-9 flex-1 rounded-xl border border-[#177373]/30 bg-white font-bold text-[#2A231D] dark:bg-[#223A3F] dark:text-[#E5F7F7]"
                    >
                      Kembali Edit
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-9 flex-1 rounded-xl bg-[#177373] font-bold text-white hover:bg-[#125C5C] disabled:opacity-55"
                    >
                      {saving ? 'Menyimpan...' : 'Ya, Simpan Perubahan'}
                    </button>
                  </div>
                </div>
              )}

              {/* Tactile Numpad */}
              <div className="grid grid-cols-4 gap-2">
                {['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', 'BS', 'C', '0', '000'].map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleNumpadKey(key)}
                      aria-label={
                        key === 'BS'
                          ? 'Hapus satu digit'
                          : key === 'C'
                            ? 'Bersihkan nominal'
                            : `Tombol ${key}`
                      }
                      className="flex h-12 items-center justify-center rounded-2xl border border-[#DFD2BE] bg-white font-mono text-base font-semibold text-[#2A231D] active:scale-95 dark:border-[#3A322A] dark:bg-[#221E1A] dark:text-[#F5EFE6]"
                    >
                      {key === 'BS' ? <Delete className="h-4 w-4" /> : key}
                    </button>
                  )
                )}
                <button
                  type="submit"
                  disabled={saving}
                  aria-label={isEditMode ? 'Simpan perubahan transaksi' : 'Simpan transaksi'}
                  className="flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-[#1F8A8A] text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#176E6E] active:scale-95 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-5 w-5" />}
                  <span>{isEditMode ? 'Perbarui' : 'Simpan'}</span>
                </button>
              </div>
            </form>
          )}

          {/* MODE: SCAN RECEIPT AI */}
          {mode === 'scan' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#4A4036] dark:text-[#D4C9BC]">
                <span>AI hanya membuat draft — Anda selalu mengonfirmasi sebelum disimpan.</span>
                <span className="font-mono font-bold text-[#146E6E] dark:text-[#5CD6D6] whitespace-nowrap">
                  {state.aiQuota.unlimited
                    ? 'Pro: Unlimited'
                    : `Kuota ${state.aiQuota.used}/${state.aiQuota.limit}`}
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleReceiptFile(file);
                }}
              />

              {!scanDraft && (
                <div className="rounded-2xl border-2 border-dashed border-[#D2C2AA] bg-white/75 p-6 text-center dark:border-[#463D34] dark:bg-[#1E1A16]">
                  {scanLoading ? (
                    <div className="flex flex-col items-center gap-3 py-4">
                      <Loader2 className="h-8 w-8 animate-spin text-[#1F8A8A]" />
                      <p className="text-sm font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                        Membaca struk belanja dengan AI...
                      </p>
                      <p className="text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                        Foto otomatis dikompresi & metadata EXIF dihapus sebelum dikirim.
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C7EAF0] text-[#146E6E]">
                        <Camera className="h-7 w-7" />
                      </div>
                      <div>
                        <p className="font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                          Foto atau Unggah Struk Belanja
                        </p>
                        <p className="mt-1 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                          JPG, PNG, WebP (maks 5 MB). Cocok untuk Indomaret, Alfamart, kafe, dan restoran.
                        </p>
                      </div>
                      <div className="mt-2 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex h-11 items-center gap-2 rounded-xl bg-[#1F8A8A] px-5 text-sm font-semibold text-white hover:bg-[#176E6E]"
                        >
                          <Upload className="h-4 w-4" />
                          Pilih Foto Struk
                        </button>
                        <button
                          type="button"
                          onClick={handleContinueManualFromScan}
                          className="flex h-11 items-center rounded-xl border border-[#DFD2BE] px-4 text-sm font-semibold text-[#3A322B] hover:bg-[#F3E9D8] dark:border-[#3E362E] dark:text-[#D4C9BC]"
                        >
                          Input Manual
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Resilient AI Error Fallback Card (Scan) */}
              {scanError && (
                <div
                  role="alert"
                  className="space-y-3 rounded-2xl border border-[#B43D36]/30 bg-[#B43D36]/10 p-4 text-xs text-[#8C251F] dark:border-[#F48A84]/30 dark:bg-[#3A1E1C] dark:text-[#FFD1CE]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <p className="font-semibold leading-relaxed">{scanError.message}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {scanError.retryable && lastScanFile && (
                      <button
                        type="button"
                        disabled={scanLoading}
                        onClick={() => {
                          handleReceiptFile(lastScanFile);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1F8A8A] px-3.5 text-xs font-bold text-white hover:bg-[#176E6E] disabled:opacity-60"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Coba Lagi
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleContinueManualFromScan}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#8C251F]/30 bg-white px-3.5 text-xs font-bold text-[#2A231D] hover:bg-[#FBF3E4] dark:border-[#F48A84]/40 dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                    >
                      Input Manual
                    </button>
                  </div>
                </div>
              )}

              {/* Draft Review Screen */}
              {scanDraft && (
                <div className="space-y-3.5 rounded-2xl border border-[#DFD2BE] bg-white p-4 dark:border-[#3E362E] dark:bg-[#1E1A16]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]">
                      Draft Hasil Scan (Periksa & Koreksi)
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                      Keyakinan {Math.round(scanDraft.extracted.confidence * 100)}%
                    </span>
                  </div>

                  {scanPreviewUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={scanPreviewUrl}
                      alt="Pratinjau foto struk"
                      className="max-h-36 w-full rounded-xl object-contain bg-[#FBF3E4] dark:bg-[#2A2520]"
                    />
                  )}

                  {scanDraft.warnings.length > 0 && (
                    <div className="flex items-start gap-2 rounded-xl bg-[#FFE9A8]/70 p-3 text-xs text-[#593E00] dark:bg-[#5E480F]/50 dark:text-[#FFE9A8]">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Perlu diperiksa:</p>
                        <p>{scanDraft.warnings.join(', ')}</p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                        Toko / Merchant
                      </label>
                      <input
                        type="text"
                        value={scanMerchant}
                        onChange={(e) => setScanMerchant(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                        Total (Rp)
                      </label>
                      <input
                        type="number"
                        value={scanAmount}
                        onChange={(e) => setScanAmount(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 font-mono text-sm font-bold text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                        Tanggal
                      </label>
                      <input
                        type="date"
                        value={scanDate}
                        onChange={(e) => setScanDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                        Rekening
                      </label>
                      <select
                        value={scanAccId}
                        onChange={(e) => setScanAccId(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                      >
                        {wsAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-[#4A4036] dark:text-[#D4C9BC]">
                        Kategori
                      </label>
                      <select
                        value={scanCatId}
                        onChange={(e) => setScanCatId(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#DFD2BE] bg-[#FFFAF0] px-3 text-sm text-[#2A231D] dark:border-[#3E362E] dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                      >
                        <option value="">Umum</option>
                        {wsCategories
                          .filter((c) => c.kind === 'expense')
                          .map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setScanDraft(null);
                        setScanPreviewUrl(null);
                      }}
                      className="h-11 flex-1 rounded-xl border border-[#DFD2BE] text-sm font-semibold text-[#3A322B] dark:border-[#3E362E] dark:text-[#D4C9BC]"
                    >
                      Buang
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmScan}
                      className="h-11 flex-1 rounded-xl bg-[#1F8A8A] text-sm font-bold text-white hover:bg-[#176E6E]"
                    >
                      Konfirmasi & Simpan
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MODE: NATURAL LANGUAGE INPUT */}
          {mode === 'nl' && (
            <div className="space-y-4">
              <p className="text-xs font-medium text-[#4A4036] dark:text-[#D4C9BC]">
                Ketik transaksi seperti mengirim pesan. Pola sederhana diproses lokal tanpa menghabiskan kuota AI. Transaksi hanya disimpan setelah kamu mengonfirmasi.
              </p>

              <div className="space-y-2">
                <textarea
                  rows={3}
                  aria-label="Ketik kalimat transaksi bahasa sehari-hari"
                  placeholder='Contoh: "Tadi beli makan 25rb pakai SeaBank" atau "Transfer 150k dari SeaBank ke DANA"'
                  value={nlText}
                  onChange={(e) => setNlText(e.target.value)}
                  className="w-full rounded-2xl border border-[#DFD2BE] bg-white p-3.5 text-sm text-[#2A231D] placeholder:text-[#6E6053] focus:border-[#1F8A8A] focus:outline-none dark:border-[#3E362E] dark:bg-[#1E1A16] dark:text-[#F5EFE6] dark:placeholder:text-[#9E9080]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Beli kopi 22rb pakai DANA',
                    'Makan siang 30rb tunai',
                    'Transfer 200k dari SeaBank ke DANA',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setNlText(sample);
                        handleParseNl(sample);
                      }}
                      className="rounded-full border border-[#DFD2BE] bg-white px-3 py-1 text-xs font-medium text-[#3A322B] hover:border-[#1F8A8A] dark:border-[#3E362E] dark:bg-[#221E1A] dark:text-[#D4C9BC]"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={nlLoading}
                onClick={() => handleParseNl()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1F8A8A] text-sm font-semibold text-white hover:bg-[#176E6E] disabled:opacity-60"
              >
                {nlLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>Buat Draft Transaksi</span>
              </button>

              {/* Resilient AI Error Fallback Card (NL) */}
              {nlError && (
                <div
                  role="alert"
                  className="space-y-3 rounded-2xl border border-[#B43D36]/30 bg-[#B43D36]/10 p-4 text-xs text-[#8C251F] dark:border-[#F48A84]/30 dark:bg-[#3A1E1C] dark:text-[#FFD1CE]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <p className="font-semibold leading-relaxed">{nlError.message}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {nlError.retryable && (
                      <button
                        type="button"
                        disabled={nlLoading}
                        onClick={() => handleParseNl()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1F8A8A] px-3.5 text-xs font-bold text-white hover:bg-[#176E6E] disabled:opacity-60"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Coba Lagi
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleContinueManualFromNl}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#8C251F]/30 bg-white px-3.5 text-xs font-bold text-[#2A231D] hover:bg-[#FBF3E4] dark:border-[#F48A84]/40 dark:bg-[#2A2520] dark:text-[#F5EFE6]"
                    >
                      Input Manual
                    </button>
                  </div>
                </div>
              )}

              {nlDrafts.length > 0 && (
                <div className="space-y-3">
                  {nlDrafts.map((draft, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[#1F8A8A]/35 bg-white p-4 dark:bg-[#1E1A16]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#146E6E] dark:text-[#5CD6D6]">
                            Draft{' '}
                            {draft.type === 'transfer'
                              ? 'Transfer'
                              : draft.type === 'income'
                                ? 'Uang Masuk'
                                : 'Uang Keluar'}
                            {' · '}
                            {draft.source === 'local' ? 'Parser Lokal (0 kuota)' : 'Gemini AI'}
                          </p>
                          <h4 className="mt-1 font-display text-base font-bold text-[#2A231D] dark:text-[#F5EFE6]">
                            {draft.description}
                          </h4>
                          <p className="mt-0.5 text-xs font-medium text-[#5E5247] dark:text-[#C7BCAE]">
                            {draft.occurred_on}
                            {draft.category_name ? ` · ${draft.category_name}` : ''}
                            {draft.account_name ? ` · ${draft.account_name}` : ''}
                            {draft.to_account_name ? ` → ${draft.to_account_name}` : ''}
                          </p>
                        </div>
                        <p className="font-mono text-lg font-bold text-[#2A231D] tabular-nums dark:text-[#F5EFE6]">
                          {formatMoney(centsToDecimal(draft.amount * 100))}
                        </p>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setTxType(draft.type);
                            setExpr(String(draft.amount));
                            setDescription(draft.description);
                            setOccurredOn(draft.occurred_on);
                            setMode('manual');
                          }}
                          className="h-10 flex-1 rounded-xl border border-[#DFD2BE] text-xs font-semibold text-[#3A322B] dark:border-[#3E362E] dark:text-[#D4C9BC]"
                        >
                          Ubah Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmNlDraft(draft)}
                          className="h-10 flex-1 rounded-xl bg-[#1F8A8A] text-xs font-bold text-white hover:bg-[#176E6E]"
                        >
                          Konfirmasi & Simpan
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
