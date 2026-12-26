import {
  formatMoney,
  parseShorthandAmount,
  type CategoryDto,
  type DeleteTransactionResultDto,
  type FinanceTransactionDto,
  type FinanceTransactionType,
  type FinancialAccountDto,
  type PaginatedTransactionsDto,
  type TransferResultDto,
} from '@mywealth/shared';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

type QuickAddMode = 'EXPENSE' | 'INCOME' | 'TRANSFER';

const TYPE_META: Record<
  FinanceTransactionType,
  { label: string; badgeVariant: 'default' | 'warning' | 'secondary' | 'destructive' }
> = {
  INCOME: { label: 'Thu nhập (+)', badgeVariant: 'default' },
  EXPENSE: { label: 'Chi tiêu (-)', badgeVariant: 'destructive' },
  TRANSFER_IN: { label: 'Nhận chuyển khoản', badgeVariant: 'secondary' },
  TRANSFER_OUT: { label: 'Chuyển khoản đi', badgeVariant: 'secondary' },
  ADJUSTMENT: { label: 'Đối soát', badgeVariant: 'warning' },
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function tryParse(raw: string): string | null {
  try {
    return parseShorthandAmount(raw);
  } catch {
    return null;
  }
}

function flattenCategories(tree: CategoryDto[]): { id: string; label: string; kind: string }[] {
  const out: { id: string; label: string; kind: string }[] = [];
  for (const parent of tree) {
    out.push({ id: parent.id, label: parent.name, kind: parent.kind });
    for (const child of parent.children) {
      out.push({ id: child.id, label: `${parent.name} / ${child.name}`, kind: child.kind });
    }
  }
  return out;
}

export function TransactionsPage() {
  const [accounts, setAccounts] = useState<FinancialAccountDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [pageData, setPageData] = useState<PaginatedTransactionsDto | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Filters
  const [filterAccountId, setFilterAccountId] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');

  // Quick-Add state
  const [mode, setMode] = useState<QuickAddMode>('EXPENSE');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [feeRaw, setFeeRaw] = useState('0');
  const [receivedRaw, setReceivedRaw] = useState('');
  const [txnDate, setTxnDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit state
  const [editing, setEditing] = useState<FinanceTransactionDto | null>(null);
  const [editAmountRaw, setEditAmountRaw] = useState('');
  const [editFeeRaw, setEditFeeRaw] = useState('0');
  const [editDate, setEditDate] = useState(todayIso());
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation state
  const [deleting, setDeleting] = useState<FinanceTransactionDto | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const flatCategories = useMemo(() => flattenCategories(categories), [categories]);
  const modeCategories = useMemo(
    () => flatCategories.filter((c) => c.kind === mode),
    [flatCategories, mode],
  );

  const fromAccount = accounts.find((a) => a.id === accountId);
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const isCrossCurrency =
    mode === 'TRANSFER' &&
    fromAccount &&
    toAccount &&
    fromAccount.currencyCode !== toAccount.currencyCode;

  const amountParsed = tryParse(amountRaw);
  const feeParsed = tryParse(feeRaw || '0');
  const receivedParsed = receivedRaw ? tryParse(receivedRaw) : null;

  const loadReferenceData = useCallback(async () => {
    const [accList, catTree] = await Promise.all([
      apiFetch<FinancialAccountDto[]>('/financial-accounts'),
      apiFetch<CategoryDto[]>('/categories'),
    ]);
    setAccounts(accList);
    setCategories(catTree);
    setAccountId((prev) => prev || accList[0]?.id || '');
    setToAccountId((prev) => prev || accList[1]?.id || accList[0]?.id || '');
  }, []);

  const loadTransactions = useCallback(async () => {
    setStatus('loading');
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (filterAccountId) params.set('accountId', filterAccountId);
      if (filterType) params.set('type', filterType);
      if (filterFrom) params.set('from', filterFrom);
      if (filterTo) params.set('to', filterTo);
      const qs = params.toString();
      const data = await apiFetch<PaginatedTransactionsDto>(
        `/transactions${qs ? `?${qs}` : ''}`,
      );
      setPageData(data);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải danh sách giao dịch.',
      );
      setStatus('error');
    }
  }, [filterAccountId, filterType, filterFrom, filterTo]);

  useEffect(() => {
    void loadReferenceData()
      .catch(() => {
        // Error surfaced in transaction load/form
      })
      .finally(() => {
        void loadTransactions();
      });
  }, [loadReferenceData, loadTransactions]);

  const handleQuickAdd = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    if (!accountId) {
      setFeedback({ type: 'error', text: 'Vui lòng tạo ít nhất 1 tài khoản trước.' });
      return;
    }
    if (!amountParsed || amountParsed === '0') {
      setFeedback({ type: 'error', text: 'Số tiền phải lớn hơn 0 (ví dụ: 50k, 2.5tr).' });
      return;
    }
    if (!feeParsed) {
      setFeedback({ type: 'error', text: 'Phí giao dịch không hợp lệ.' });
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'TRANSFER') {
        if (isCrossCurrency && !receivedParsed) {
          setFeedback({
            type: 'error',
            text: 'Chuyển khoản khác tiền tệ bắt buộc nhập số tiền thực nhận.',
          });
          setSubmitting(false);
          return;
        }
        await apiFetch<TransferResultDto>('/transfers', {
          method: 'POST',
          body: JSON.stringify({
            fromAccountId: accountId,
            toAccountId,
            amount: amountParsed,
            feeAmount: feeParsed,
            ...(isCrossCurrency && receivedParsed ? { receivedAmount: receivedParsed } : {}),
            transactionDate: txnDate,
            ...(note.trim() ? { note: note.trim() } : {}),
          }),
        });
        setFeedback({
          type: 'success',
          text: 'Đã tạo chuyển khoản nội bộ 2 bút toán (TRANSFER_OUT + TRANSFER_IN).',
        });
      } else {
        await apiFetch<FinanceTransactionDto>('/transactions', {
          method: 'POST',
          body: JSON.stringify({
            accountId,
            ...(categoryId ? { categoryId } : {}),
            type: mode,
            amount: amountParsed,
            feeAmount: feeParsed,
            transactionDate: txnDate,
            ...(note.trim() ? { note: note.trim() } : {}),
          }),
        });
        setFeedback({
          type: 'success',
          text: `Đã ghi nhận giao dịch ${mode === 'INCOME' ? 'Thu nhập' : 'Chi tiêu'}.`,
        });
      }
      setAmountRaw('');
      setFeeRaw('0');
      setReceivedRaw('');
      setNote('');
      await loadTransactions();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể lưu giao dịch.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (txn: FinanceTransactionDto) => {
    setEditing(txn);
    setEditAmountRaw(txn.amount);
    setEditFeeRaw(txn.feeAmount);
    setEditDate(txn.transactionDate);
    setEditNote(txn.note ?? '');
    setFeedback(null);
  };

  const handleEdit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const parsedAmt = tryParse(editAmountRaw);
    const parsedFee = tryParse(editFeeRaw || '0');
    if (!parsedAmt || !parsedFee) {
      setFeedback({ type: 'error', text: 'Số tiền hoặc phí không hợp lệ.' });
      return;
    }

    setSavingEdit(true);
    try {
      await apiFetch<FinanceTransactionDto>(`/transactions/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          amount: parsedAmt,
          feeAmount: parsedFee,
          transactionDate: editDate,
          note: editNote.trim() ? editNote.trim() : null,
        }),
      });
      setEditing(null);
      setFeedback({ type: 'success', text: 'Đã cập nhật giao dịch và ghi audit_logs.' });
      await loadTransactions();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể sửa giao dịch.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      const res = await apiFetch<DeleteTransactionResultDto>(`/transactions/${deleting.id}`, {
        method: 'DELETE',
      });
      setDeleting(null);
      setFeedback({
        type: 'success',
        text: res.transferGroupId
          ? `Đã xóa mềm cả ${res.deletedCount} bút toán của cặp chuyển khoản nội bộ.`
          : 'Đã xóa mềm giao dịch và ghi audit_logs.',
      });
      await loadTransactions();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể xóa giao dịch.',
      });
    } finally {
      setDeletingBusy(false);
    }
  };

  const summaryCurrencies = useMemo(() => {
    if (!pageData) return [];
    return Array.from(
      new Set([
        ...Object.keys(pageData.summary.incomeByCurrency),
        ...Object.keys(pageData.summary.expenseByCurrency),
      ]),
    );
  }, [pageData]);

  return (
    <div className="space-y-6">
      {/* Quick-Add Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Ghi nhanh giao dịch (Quick-Add)</CardTitle>
              <CardDescription>
                Hỗ trợ nhập tắt: <code>50k</code>, <code>2.5tr</code>, <code>1ty</code>. Chuyển
                khoản nội bộ không tính vào tổng Thu/Chi.
              </CardDescription>
            </div>
            <div className="flex rounded-md bg-muted p-1">
              {(
                [
                  { id: 'EXPENSE', label: 'Chi tiêu' },
                  { id: 'INCOME', label: 'Thu nhập' },
                  { id: 'TRANSFER', label: 'Chuyển khoản' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setCategoryId('');
                    setFeedback(null);
                  }}
                  className={`rounded-sm px-3 py-1 text-xs font-medium transition-colors ${
                    mode === tab.id
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleQuickAdd(e)} className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <label className="text-xs font-medium">
                {mode === 'TRANSFER' ? 'Tài khoản nguồn' : 'Tài khoản'}
              </label>
              <select
                required
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              >
                {accounts.length === 0 && <option value="">Chưa có tài khoản</option>}
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currencyCode})
                  </option>
                ))}
              </select>
            </div>

            {mode === 'TRANSFER' ? (
              <div className="space-y-1">
                <label className="text-xs font-medium">Tài khoản đích</label>
                <select
                  required
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currencyCode})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-medium">Danh mục</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  <option value="">— Không chọn —</option>
                  {modeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-medium">
                Số tiền {fromAccount ? `(${fromAccount.currencyCode})` : ''}
              </label>
              <input
                required
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                placeholder="VD: 50k, 2.5tr"
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
              {amountParsed && fromAccount && (
                <p className="text-[11px] text-muted-foreground">
                  {formatMoney(amountParsed, fromAccount.currencyCode)}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Ngày giao dịch</label>
              <input
                type="date"
                required
                value={txnDate}
                onChange={(e) => setTxnDate(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">Phí (tùy chọn)</label>
              <input
                value={feeRaw}
                onChange={(e) => setFeeRaw(e.target.value)}
                placeholder="0"
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
            </div>

            {isCrossCurrency && (
              <div className="space-y-1">
                <label className="text-xs font-medium">
                  Thực nhận ({toAccount?.currencyCode})
                </label>
                <input
                  required
                  value={receivedRaw}
                  onChange={(e) => setReceivedRaw(e.target.value)}
                  placeholder="Bắt buộc khác tiền tệ"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                />
              </div>
            )}

            <div className={`space-y-1 ${isCrossCurrency ? 'sm:col-span-1' : 'sm:col-span-2'}`}>
              <label className="text-xs font-medium">Ghi chú</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Lương tháng 12 / Cà phê"
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
            </div>

            <div className="flex items-end">
              <Button type="submit" size="sm" className="h-9 w-full" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                {mode === 'TRANSFER' ? 'Tạo chuyển khoản' : 'Lưu giao dịch'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
            feedback.type === 'error'
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-primary/40 bg-primary/10 text-primary'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filter & Cash Flow Summary */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Bộ lọc &amp; Dòng tiền</CardTitle>
            <Button variant="outline" size="sm" onClick={() => void loadTransactions()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <select
              value={filterAccountId}
              onChange={(e) => setFilterAccountId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
            >
              <option value="">Tất cả tài khoản</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
            >
              <option value="">Tất cả loại</option>
              <option value="INCOME">Thu nhập</option>
              <option value="EXPENSE">Chi tiêu</option>
              <option value="TRANSFER_OUT">Chuyển khoản đi</option>
              <option value="TRANSFER_IN">Nhận chuyển khoản</option>
              <option value="ADJUSTMENT">Đối soát</option>
            </select>
            <input
              type="date"
              value={filterFrom}
              onChange={(e) => setFilterFrom(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
            />
            <input
              type="date"
              value={filterTo}
              onChange={(e) => setFilterTo(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
            />
          </div>

          {summaryCurrencies.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {summaryCurrencies.map((ccy) => (
                <div
                  key={ccy}
                  className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs"
                >
                  <Badge variant="secondary">{ccy}</Badge>
                  <span>
                    Tổng thu:{' '}
                    <strong className="text-primary">
                      {formatMoney(pageData?.summary.incomeByCurrency[ccy] ?? '0', ccy)}
                    </strong>
                  </span>
                  <span>
                    Tổng chi (gồm phí):{' '}
                    <strong className="text-destructive">
                      {formatMoney(pageData?.summary.expenseByCurrency[ccy] ?? '0', ccy)}
                    </strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Panel */}
      {editing && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>Sửa giao dịch</CardTitle>
            <CardDescription>Mọi thay đổi sẽ được lưu vào bảng audit_logs.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleEdit(e)} className="grid gap-3 sm:grid-cols-4">
              <input
                required
                value={editAmountRaw}
                onChange={(e) => setEditAmountRaw(e.target.value)}
                placeholder="Số tiền"
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
              <input
                value={editFeeRaw}
                onChange={(e) => setEditFeeRaw(e.target.value)}
                placeholder="Phí"
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
              <input
                type="date"
                required
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
              <input
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="Ghi chú"
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
              <div className="flex justify-end gap-2 sm:col-span-4">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
                  Hủy
                </Button>
                <Button type="submit" size="sm" disabled={savingEdit}>
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  Lưu thay đổi
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Delete Confirmation */}
      {deleting && (
        <Card className="border-destructive/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" />
              Xác nhận xóa mềm giao dịch
            </CardTitle>
            <CardDescription>
              {deleting.transferGroupId
                ? 'Đây là giao dịch chuyển khoản nội bộ — hệ thống sẽ xóa mềm CẢ 2 bút toán liên quan.'
                : `Bạn có chắc muốn xóa mềm giao dịch ${formatMoney(deleting.amount, deleting.currencyCode)} ngày ${deleting.transactionDate}?`}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setDeleting(null)}>
              Hủy
            </Button>
            <Button
              variant="default"
              size="sm"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deletingBusy}
              onClick={() => void confirmDelete()}
            >
              {deletingBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              Xác nhận xóa
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Transactions List */}
      {status === 'loading' && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải giao dịch...
        </div>
      )}

      {status === 'error' && (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 pt-5">
            <span className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {errorMsg}
            </span>
            <Button variant="outline" size="sm" onClick={() => void loadTransactions()}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {status === 'ready' && pageData && pageData.items.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Chưa có giao dịch nào phù hợp với bộ lọc. Hãy dùng khung <strong>Ghi nhanh giao dịch</strong> phía trên để thêm giao dịch đầu tiên.
          </CardContent>
        </Card>
      )}

      {status === 'ready' && pageData && pageData.items.length > 0 && (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-3">Ngày</th>
                  <th className="p-3">Loại</th>
                  <th className="p-3">Tài khoản</th>
                  <th className="p-3">Danh mục / Ghi chú</th>
                  <th className="p-3 text-right">Số tiền</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pageData.items.map((txn) => {
                  const meta = TYPE_META[txn.type];
                  const canEdit = txn.type === 'INCOME' || txn.type === 'EXPENSE';
                  return (
                    <tr key={txn.id} className="hover:bg-muted/20">
                      <td className="whitespace-nowrap p-3 text-xs">{txn.transactionDate}</td>
                      <td className="p-3">
                        <Badge variant={meta.badgeVariant} className="whitespace-nowrap text-[10px]">
                          {txn.type === 'INCOME' && <ArrowDownLeft className="h-3 w-3" />}
                          {txn.type === 'EXPENSE' && <ArrowUpRight className="h-3 w-3" />}
                          {(txn.type === 'TRANSFER_IN' || txn.type === 'TRANSFER_OUT') && (
                            <ArrowLeftRight className="h-3 w-3" />
                          )}
                          {txn.type === 'ADJUSTMENT' && <Scale className="h-3 w-3" />}
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="p-3">{txn.accountName}</td>
                      <td className="p-3">
                        <p className="font-medium">{txn.categoryName ?? '—'}</p>
                        {txn.note && (
                          <p className="text-xs text-muted-foreground">{txn.note}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-3 text-right font-semibold">
                        <p>
                          {txn.type === 'EXPENSE' ||
                          txn.type === 'TRANSFER_OUT' ||
                          (txn.type === 'ADJUSTMENT' && txn.direction === 'OUT')
                            ? '-'
                            : '+'}
                          {formatMoney(txn.amount, txn.currencyCode)}
                        </p>
                        {txn.feeAmount !== '0' && (
                          <p className="text-[11px] font-normal text-muted-foreground">
                            Phí: {formatMoney(txn.feeAmount, txn.currencyCode)}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-3 text-right">
                        <div className="inline-flex gap-1">
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit(txn)}
                              aria-label="Sửa giao dịch"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleting(txn)}
                            aria-label="Xóa giao dịch"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
