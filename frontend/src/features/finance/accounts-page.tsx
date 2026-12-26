import {
  formatMoney,
  parseShorthandAmount,
  type AccountType,
  type CapitalBucket,
  type FinancialAccountDto,
  type ReconcileFinancialAccountResultDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const BUCKET_META: Record<CapitalBucket, { label: string; note: string }> = {
  EMERGENCY_SPENDING: {
    label: 'Quỹ khẩn cấp & Chi tiêu',
    note: 'Bất khả xâm phạm đối với Trading',
  },
  LONG_TERM_INVESTMENT: {
    label: 'Đầu tư dài hạn',
    note: 'Tách biệt với vốn trading ngắn hạn',
  },
  TRADING: {
    label: 'Vốn học Trading',
    note: 'Chỉ chịu rủi ro theo giới hạn Risk Rules',
  },
};

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  CASH: 'Tiền mặt',
  BANK: 'Ngân hàng',
  E_WALLET: 'Ví điện tử',
  BROKER_CASH: 'Tiền mặt sàn/CK',
};

const CURRENCIES = ['VND', 'USD', 'EUR', 'SGD', 'JPY'] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function tryParseShorthand(input: string): string | null {
  try {
    return parseShorthandAmount(input);
  } catch {
    return null;
  }
}

export function AccountsPage() {
  const [accounts, setAccounts] = useState<FinancialAccountDto[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Create form state
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('BANK');
  const [capitalBucket, setCapitalBucket] = useState<CapitalBucket>('EMERGENCY_SPENDING');
  const [currencyCode, setCurrencyCode] = useState('VND');
  const [openingBalanceRaw, setOpeningBalanceRaw] = useState('0');
  const [openingBalanceDate, setOpeningBalanceDate] = useState(todayIso());
  const [institutionName, setInstitutionName] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<FinancialAccountDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<AccountType>('BANK');
  const [editBucket, setEditBucket] = useState<CapitalBucket>('EMERGENCY_SPENDING');
  const [editInstitution, setEditInstitution] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Reconcile modal state
  const [reconciling, setReconciling] = useState<FinancialAccountDto | null>(null);
  const [actualRaw, setActualRaw] = useState('');
  const [reconcileDate, setReconcileDate] = useState(todayIso());
  const [reconcileNote, setReconcileNote] = useState('');
  const [savingReconcile, setSavingReconcile] = useState(false);

  const loadAccounts = useCallback(async () => {
    setStatus('loading');
    setErrorMsg(null);
    try {
      const data = await apiFetch<FinancialAccountDto[]>('/financial-accounts');
      setAccounts(data);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'Không thể tải danh sách tài khoản tài chính.',
      );
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  // Aggregate balances strictly per bucket & currency using decimal.js (never mixes currencies!)
  const bucketTotals = useMemo(() => {
    const result: Record<CapitalBucket, Map<string, Decimal>> = {
      EMERGENCY_SPENDING: new Map(),
      LONG_TERM_INVESTMENT: new Map(),
      TRADING: new Map(),
    };

    for (const acc of accounts) {
      if (!acc.isActive) continue;
      const bucketMap = result[acc.capitalBucket];
      const prev = bucketMap.get(acc.currencyCode) ?? new Decimal(0);
      bucketMap.set(acc.currencyCode, prev.plus(new Decimal(acc.currentBalance)));
    }

    return result;
  }, [accounts]);

  const openingParsed = tryParseShorthand(openingBalanceRaw);
  const actualParsed = reconciling ? tryParseShorthand(actualRaw) : null;
  const reconcileDiff =
    reconciling && actualParsed !== null
      ? new Decimal(actualParsed).minus(new Decimal(reconciling.currentBalance))
      : null;

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    if (!openingParsed) {
      setFeedback({ type: 'error', text: 'Số dư đầu kỳ không hợp lệ (ví dụ: 10tr, 500k, 0).' });
      return;
    }

    setCreating(true);
    try {
      await apiFetch<FinancialAccountDto>('/financial-accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          accountType,
          capitalBucket,
          currencyCode,
          openingBalance: openingParsed,
          openingBalanceDate,
          ...(institutionName.trim() ? { institutionName: institutionName.trim() } : {}),
        }),
      });
      setName('');
      setOpeningBalanceRaw('0');
      setInstitutionName('');
      setShowCreate(false);
      setFeedback({
        type: 'success',
        text: 'Đã tạo tài khoản tài chính mới và ghi nhận audit_logs.',
      });
      await loadAccounts();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo tài khoản.',
      });
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (acc: FinancialAccountDto) => {
    setEditing(acc);
    setEditName(acc.name);
    setEditType(acc.accountType);
    setEditBucket(acc.capitalBucket);
    setEditInstitution(acc.institutionName ?? '');
    setEditActive(acc.isActive);
    setFeedback(null);
  };

  const handleEdit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      await apiFetch<FinancialAccountDto>(`/financial-accounts/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          accountType: editType,
          capitalBucket: editBucket,
          institutionName: editInstitution.trim() ? editInstitution.trim() : null,
          isActive: editActive,
        }),
      });
      setEditing(null);
      setFeedback({ type: 'success', text: 'Đã cập nhật thông tin tài khoản.' });
      await loadAccounts();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể cập nhật tài khoản.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const openReconcile = (acc: FinancialAccountDto) => {
    setReconciling(acc);
    setActualRaw(acc.currentBalance);
    setReconcileDate(todayIso());
    setReconcileNote('');
    setFeedback(null);
  };

  const handleReconcile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!reconciling) return;
    if (!actualParsed) {
      setFeedback({ type: 'error', text: 'Số dư thực tế không hợp lệ (ví dụ: 9.95tr).' });
      return;
    }

    setSavingReconcile(true);
    setFeedback(null);
    try {
      const result = await apiFetch<ReconcileFinancialAccountResultDto>(
        `/financial-accounts/${reconciling.id}/reconcile`,
        {
          method: 'POST',
          body: JSON.stringify({
            actualBalance: actualParsed,
            asOfDate: reconcileDate,
            ...(reconcileNote.trim() ? { note: reconcileNote.trim() } : {}),
          }),
        },
      );
      setReconciling(null);
      setFeedback({
        type: 'success',
        text:
          result.adjustmentTransactionId === null
            ? 'Số dư đã khớp thực tế, không cần tạo bút toán điều chỉnh.'
            : `Đã đối soát thành công (chênh lệch ${formatMoney(result.difference, result.account.currencyCode)}), đã sinh giao dịch ADJUSTMENT và ghi audit_logs.`,
      });
      await loadAccounts();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Đối soát số dư thất bại.',
      });
    } finally {
      setSavingReconcile(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Wallet className="h-5 w-5 text-primary" />
            Tài khoản tài chính &amp; 3 Vùng vốn
          </h2>
          <p className="text-sm text-muted-foreground">
            Nguồn sự thật duy nhất (SSOT) cho tiền mặt. Không cộng trộn các loại tiền tệ khác nhau
            khi chưa có tỷ giá FX.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadAccounts()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Tải lại
          </Button>
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" />
            Thêm tài khoản
          </Button>
        </div>
      </div>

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

      {/* Bucket Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {(['EMERGENCY_SPENDING', 'LONG_TERM_INVESTMENT', 'TRADING'] as const).map((bucket) => {
          const entries = Array.from(bucketTotals[bucket].entries());
          return (
            <Card key={bucket}>
              <CardHeader className="pb-2">
                <CardTitle>{BUCKET_META[bucket].label}</CardTitle>
                <CardDescription>{BUCKET_META[bucket].note}</CardDescription>
              </CardHeader>
              <CardContent>
                {entries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Chưa có tài khoản đang hoạt động</p>
                ) : (
                  <div className="space-y-1">
                    {entries.map(([ccy, amount]) => (
                      <p key={ccy} className="text-xl font-bold">
                        {formatMoney(amount.toFixed(), ccy)}
                      </p>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[11px] text-muted-foreground">Nguồn: CALCULATED</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Create Form */}
      {showCreate && (
        <Card>
          <CardHeader>
            <CardTitle>Tạo tài khoản mới</CardTitle>
            <CardDescription>
              Hỗ trợ nhập tắt tiếng Việt cho số dư đầu kỳ (ví dụ: <code>50k</code>,{' '}
              <code>2.5tr</code>, <code>1ty</code>).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="acc-name" className="text-sm font-medium">
                  Tên tài khoản
                </label>
                <input
                  id="acc-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Vietcombank Chi tiêu"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acc-inst" className="text-sm font-medium">
                  Ngân hàng / Tổ chức (tùy chọn)
                </label>
                <input
                  id="acc-inst"
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  placeholder="VD: Vietcombank, SSI, MoMo..."
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acc-bucket" className="text-sm font-medium">
                  Vùng vốn (capital_bucket)
                </label>
                <select
                  id="acc-bucket"
                  value={capitalBucket}
                  onChange={(e) => setCapitalBucket(e.target.value as CapitalBucket)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="EMERGENCY_SPENDING">Quỹ khẩn cấp &amp; Chi tiêu</option>
                  <option value="LONG_TERM_INVESTMENT">Đầu tư dài hạn</option>
                  <option value="TRADING">Vốn học Trading</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acc-type" className="text-sm font-medium">
                  Loại tài khoản
                </label>
                <select
                  id="acc-type"
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as AccountType)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acc-currency" className="text-sm font-medium">
                  Tiền tệ
                </label>
                <select
                  id="acc-currency"
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acc-opening-date" className="text-sm font-medium">
                  Ngày chốt số dư đầu kỳ
                </label>
                <input
                  id="acc-opening-date"
                  type="date"
                  required
                  value={openingBalanceDate}
                  onChange={(e) => setOpeningBalanceDate(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="acc-opening-bal" className="text-sm font-medium">
                  Số dư đầu kỳ
                </label>
                <input
                  id="acc-opening-bal"
                  required
                  value={openingBalanceRaw}
                  onChange={(e) => setOpeningBalanceRaw(e.target.value)}
                  placeholder="VD: 10tr hoặc 10000000"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <p className="text-xs text-muted-foreground">
                  Xem trước:{' '}
                  {openingParsed !== null ? (
                    <span className="font-medium text-foreground">
                      {formatMoney(openingParsed, currencyCode)}
                    </span>
                  ) : (
                    <span className="text-destructive">Giá trị chưa hợp lệ</span>
                  )}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Tạo tài khoản
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Edit Panel */}
      {editing && (
        <Card>
          <CardHeader>
            <CardTitle>Sửa thông tin: {editing.name}</CardTitle>
            <CardDescription>
              Không cho phép sửa âm thầm số dư đầu kỳ/tiền tệ. Muốn điều chỉnh số dư, hãy dùng nút{' '}
              <strong>Đối soát</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleEdit(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Tên tài khoản</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Ngân hàng / Tổ chức</label>
                <input
                  value={editInstitution}
                  onChange={(e) => setEditInstitution(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Vùng vốn</label>
                <select
                  value={editBucket}
                  onChange={(e) => setEditBucket(e.target.value as CapitalBucket)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="EMERGENCY_SPENDING">Quỹ khẩn cấp &amp; Chi tiêu</option>
                  <option value="LONG_TERM_INVESTMENT">Đầu tư dài hạn</option>
                  <option value="TRADING">Vốn học Trading</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Loại tài khoản</label>
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as AccountType)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                Tài khoản đang hoạt động
              </label>
              <div className="flex items-center justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  Lưu thay đổi
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Reconcile Panel */}
      {reconciling && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle>Đối soát số dư thực tế: {reconciling.name}</CardTitle>
            <CardDescription>
              Hệ thống sẽ tự sinh một bút toán <code>ADJUSTMENT</code> (chênh lệch) và ghi{' '}
              <code>audit_logs</code> thay vì ghi đè số dư đầu kỳ.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleReconcile(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-md border border-border bg-muted/30 p-3 text-sm sm:col-span-2">
                <p className="text-xs text-muted-foreground">Số dư hệ thống hiện tại</p>
                <p className="text-lg font-bold">
                  {formatMoney(reconciling.currentBalance, reconciling.currencyCode)}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Số dư thực tế ({reconciling.currencyCode})</label>
                <input
                  required
                  value={actualRaw}
                  onChange={(e) => setActualRaw(e.target.value)}
                  placeholder="VD: 17.439tr"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
                {reconcileDiff !== null && (
                  <p className="text-xs text-muted-foreground">
                    Chênh lệch sẽ hạch toán:{' '}
                    <span
                      className={`font-semibold ${
                        reconcileDiff.isZero()
                          ? 'text-foreground'
                          : reconcileDiff.gt(0)
                            ? 'text-primary'
                            : 'text-destructive'
                      }`}
                    >
                      {reconcileDiff.gt(0) ? '+' : ''}
                      {formatMoney(reconcileDiff.toFixed(), reconciling.currencyCode)}
                    </span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Ngày đối soát</label>
                <input
                  type="date"
                  required
                  value={reconcileDate}
                  onChange={(e) => setReconcileDate(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-sm font-medium">Ghi chú (tùy chọn)</label>
                <input
                  value={reconcileNote}
                  onChange={(e) => setReconcileNote(e.target.value)}
                  placeholder="VD: Lệch phí chuyển khoản / kiểm đếm ví"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setReconciling(null)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={savingReconcile}>
                  {savingReconcile && <Loader2 className="h-4 w-4 animate-spin" />}
                  Xác nhận đối soát
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Accounts List */}
      {status === 'loading' && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải danh sách tài khoản...
        </div>
      )}

      {status === 'error' && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <div className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {errorMsg}
            </div>
            <Button variant="outline" size="sm" onClick={() => void loadAccounts()}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {status === 'ready' && accounts.length === 0 && (
        <Card>
          <CardContent className="space-y-3 py-10 text-center">
            <Wallet className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium">Chưa có tài khoản tài chính nào</p>
            <p className="text-xs text-muted-foreground">
              Hãy tạo tài khoản đầu tiên (ví dụ: Quỹ khẩn cấp) để bắt đầu theo dõi số dư theo 3 vùng
              vốn.
            </p>
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" />
              Tạo tài khoản đầu tiên
            </Button>
          </CardContent>
        </Card>
      )}

      {status === 'ready' && accounts.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {accounts.map((acc) => (
            <Card key={acc.id} className={!acc.isActive ? 'opacity-70' : undefined}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="flex flex-wrap items-center gap-2">
                      <span>{acc.name}</span>
                      {!acc.isActive && <Badge variant="secondary">Ngưng sử dụng</Badge>}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {ACCOUNT_TYPE_LABELS[acc.accountType]}
                      {acc.institutionName ? ` · ${acc.institutionName}` : ''} ·{' '}
                      {BUCKET_META[acc.capitalBucket].label}
                    </CardDescription>
                  </div>
                  <Badge variant="default" className="shrink-0 whitespace-nowrap">
                    {acc.currencyCode}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-2xl font-bold">
                    {formatMoney(acc.currentBalance, acc.currencyCode)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Số dư đầu kỳ: {formatMoney(acc.openingBalance, acc.currencyCode)} (
                    {acc.openingBalanceDate}) · Nguồn: {acc.source}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => openReconcile(acc)}>
                    <Scale className="h-3.5 w-3.5" />
                    Đối soát
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => openEdit(acc)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Sửa
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
