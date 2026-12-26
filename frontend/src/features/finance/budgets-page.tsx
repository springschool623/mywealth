import {
  formatMoney,
  formatPercent,
  parseShorthandAmount,
  type BudgetItemDto,
  type CategoryDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PiggyBank,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

function currentMonthIso(): string {
  return new Date().toISOString().slice(0, 7);
}

function tryParse(raw: string): string | null {
  try {
    return parseShorthandAmount(raw);
  } catch {
    return null;
  }
}

export function BudgetsPage() {
  const [month, setMonth] = useState(currentMonthIso());
  const [items, setItems] = useState<BudgetItemDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const [categoryId, setCategoryId] = useState('');
  const [limitRaw, setLimitRaw] = useState('');
  const [currencyCode, setCurrencyCode] = useState('VND');
  const [saving, setSaving] = useState(false);

  const expenseCategories = useMemo(() => {
    const out: { id: string; label: string }[] = [];
    for (const parent of categories) {
      if (parent.kind !== 'EXPENSE') continue;
      out.push({ id: parent.id, label: parent.name });
      for (const child of parent.children) {
        out.push({ id: child.id, label: `${parent.name} / ${child.name}` });
      }
    }
    return out;
  }, [categories]);

  const loadData = useCallback(async () => {
    setStatus('loading');
    setErrorMsg(null);
    try {
      const [budgetList, catTree] = await Promise.all([
        apiFetch<BudgetItemDto[]>(`/budgets?month=${month}`),
        apiFetch<CategoryDto[]>('/categories'),
      ]);
      setItems(budgetList);
      setCategories(catTree);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải dữ liệu ngân sách.',
      );
      setStatus('error');
    }
  }, [month]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!categoryId && expenseCategories.length > 0) {
      setCategoryId(expenseCategories[0]!.id);
    }
  }, [categoryId, expenseCategories]);

  const limitParsed = tryParse(limitRaw);

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    if (!limitParsed || limitParsed === '0') {
      setFeedback({ type: 'error', text: 'Hạn mức phải lớn hơn 0 (ví dụ: 5tr).' });
      return;
    }

    setSaving(true);
    try {
      await apiFetch<BudgetItemDto>('/budgets', {
        method: 'PUT',
        body: JSON.stringify({
          categoryId,
          month,
          limitAmount: limitParsed,
          currencyCode,
        }),
      });
      setLimitRaw('');
      setFeedback({
        type: 'success',
        text: `Đã lưu hạn mức ngân sách tháng ${month} và ghi audit_logs.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể lưu ngân sách.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <PiggyBank className="h-5 w-5 text-primary" />
            Ngân sách tháng
          </h2>
          <p className="text-sm text-muted-foreground">
            Tự động cộng gộp chi tiêu thực tế (kể cả danh mục con và phí) theo tháng đã chọn.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          />
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Đặt / Cập nhật hạn mức ({month})</CardTitle>
          <CardDescription>
            Hỗ trợ nhập tắt tiếng Việt (ví dụ: <code>3tr</code>, <code>500k</code>).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSave(e)} className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <label className="text-xs font-medium">Danh mục chi tiêu</label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Hạn mức tháng</label>
              <input
                required
                value={limitRaw}
                onChange={(e) => setLimitRaw(e.target.value)}
                placeholder="VD: 5tr"
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              />
              {limitParsed && (
                <p className="text-[11px] text-muted-foreground">
                  {formatMoney(limitParsed, currencyCode)}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Tiền tệ</label>
              <select
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              >
                <option value="VND">VND</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="SGD">SGD</option>
                <option value="JPY">JPY</option>
              </select>
            </div>
            <div className="flex items-end">
              <Button type="submit" size="sm" className="h-9 w-full" disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Lưu hạn mức
              </Button>
            </div>
          </form>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`mt-4 flex items-start gap-2 rounded-md border p-3 text-xs ${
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
        </CardContent>
      </Card>

      {status === 'loading' && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải ngân sách...
        </div>
      )}

      {status === 'error' && (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 pt-5">
            <span className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {errorMsg}
            </span>
            <Button variant="outline" size="sm" onClick={() => void loadData()}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {status === 'ready' && items.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Chưa thiết lập ngân sách nào cho tháng {month}. Hãy chọn danh mục chi tiêu và đặt hạn
            mức đầu tiên ở trên.
          </CardContent>
        </Card>
      )}

      {status === 'ready' && items.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => {
            const pctDecimal = new Decimal(item.usagePct);
            const isNearLimit = !item.isExceeded && pctDecimal.gte(80);
            const barWidth = pctDecimal.gt(100) ? '100%' : `${pctDecimal.toFixed(0)}%`;

            return (
              <Card key={item.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>{item.categoryName}</CardTitle>
                    {item.isExceeded ? (
                      <Badge variant="destructive">
                        <AlertTriangle className="h-3 w-3" />
                        Vượt ngân sách
                      </Badge>
                    ) : isNearLimit ? (
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" />
                        Sắp đạt hạn mức
                      </Badge>
                    ) : (
                      <Badge variant="default">
                        <CheckCircle2 className="h-3 w-3" />
                        Trong hạn mức
                      </Badge>
                    )}
                  </div>
                  <CardDescription>
                    Sử dụng {formatPercent(item.usagePct)} · Nguồn: {item.source}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full transition-all ${
                        item.isExceeded
                          ? 'bg-destructive'
                          : isNearLimit
                            ? 'bg-amber-500'
                            : 'bg-primary'
                      }`}
                      style={{ width: barWidth }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <span>
                      Đã chi:{' '}
                      <strong className="text-foreground">
                        {formatMoney(item.spentAmount, item.currencyCode)}
                      </strong>
                    </span>
                    <span>
                      Hạn mức:{' '}
                      <strong className="text-foreground">
                        {formatMoney(item.limitAmount, item.currencyCode)}
                      </strong>
                    </span>
                    <span>
                      Còn lại:{' '}
                      <strong
                        className={item.isExceeded ? 'text-destructive' : 'text-primary'}
                      >
                        {formatMoney(item.remainingAmount, item.currencyCode)}
                      </strong>
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
