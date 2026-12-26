import {
  formatMoney,
  formatPercent,
  type FinanceTransactionDto,
  type FinancialAccountDto,
  type PaginatedTransactionsDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  BarChart3,
  Loader2,
  PieChart as PieChartIcon,
  RefreshCw,
  Table2,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/features/auth/auth-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import {
  buildBucketAllocationSeries,
  buildCategoryExpenseBreakdown,
  buildMonthlyCashFlowSeries,
} from './report-aggregations';

const CHART_PALETTE = [
  '#10b981', // emerald
  '#3b82f6', // blue
  '#f59e0b', // amber
  '#ef4444', // red
  '#8b5cf6', // violet
  '#06b6d4', // cyan
  '#ec4899', // pink
  '#64748b', // slate
] as const;

const BUCKET_COLORS = ['#10b981', '#3b82f6', '#f59e0b'] as const;

function currentMonthIso(): string {
  return new Date().toISOString().slice(0, 7);
}

function ViewToggle({
  view,
  onChange,
}: {
  view: 'chart' | 'table';
  onChange: (next: 'chart' | 'table') => void;
}) {
  return (
    <div className="flex rounded-md bg-muted p-0.5 text-xs">
      <button
        type="button"
        onClick={() => onChange('chart')}
        className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 font-medium transition-colors ${
          view === 'chart'
            ? 'bg-background text-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground'
        }`}
      >
        <BarChart3 className="h-3.5 w-3.5" />
        Biểu đồ
      </button>
      <button
        type="button"
        onClick={() => onChange('table')}
        className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 font-medium transition-colors ${
          view === 'table'
            ? 'bg-background text-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground'
        }`}
      >
        <Table2 className="h-3.5 w-3.5" />
        Bảng
      </button>
    </div>
  );
}

export function ReportsPage() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<FinancialAccountDto[]>([]);
  const [transactions, setTransactions] = useState<FinanceTransactionDto[]>([]);
  const [totalTxns, setTotalTxns] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedCurrency, setSelectedCurrency] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthIso());

  const [cashFlowView, setCashFlowView] = useState<'chart' | 'table'>('chart');
  const [categoryView, setCategoryView] = useState<'chart' | 'table'>('chart');
  const [bucketView, setBucketView] = useState<'chart' | 'table'>('chart');

  const loadData = useCallback(async () => {
    setStatus('loading');
    setErrorMsg(null);
    try {
      const [accList, txnPage] = await Promise.all([
        apiFetch<FinancialAccountDto[]>('/financial-accounts'),
        apiFetch<PaginatedTransactionsDto>('/transactions?limit=100'),
      ]);
      setAccounts(accList);
      setTransactions(txnPage.items);
      setTotalTxns(txnPage.total);

      const availableCurrencies = Array.from(
        new Set([
          ...accList.map((a) => a.currencyCode),
          ...txnPage.items.map((t) => t.currencyCode),
        ]),
      );
      setSelectedCurrency((prev) => {
        if (prev && availableCurrencies.includes(prev)) return prev;
        const preferred = user?.settings.reportingCurrency ?? 'VND';
        if (availableCurrencies.includes(preferred)) return preferred;
        return availableCurrencies[0] ?? preferred;
      });

      const latestTxnDate = txnPage.items[0]?.transactionDate;
      if (latestTxnDate) {
        setSelectedMonth(latestTxnDate.slice(0, 7));
      }

      setStatus('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'Không thể tải dữ liệu báo cáo tài chính.',
      );
      setStatus('error');
    }
  }, [user?.settings.reportingCurrency]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currencies = useMemo(() => {
    const set = new Set<string>();
    for (const a of accounts) set.add(a.currencyCode);
    for (const t of transactions) set.add(t.currencyCode);
    return Array.from(set);
  }, [accounts, transactions]);

  const activeCurrency = selectedCurrency || user?.settings.reportingCurrency || 'VND';

  const cashFlowSeries = useMemo(
    () => buildMonthlyCashFlowSeries(transactions, activeCurrency),
    [transactions, activeCurrency],
  );

  const categoryBreakdown = useMemo(
    () => buildCategoryExpenseBreakdown(transactions, activeCurrency, selectedMonth),
    [transactions, activeCurrency, selectedMonth],
  );

  const bucketSeries = useMemo(
    () => buildBucketAllocationSeries(accounts, activeCurrency),
    [accounts, activeCurrency],
  );

  const kpi = useMemo(() => {
    let totalCash = new Decimal(0);
    for (const b of bucketSeries) {
      totalCash = totalCash.plus(new Decimal(b.amountStr));
    }

    let totalIncome = new Decimal(0);
    let totalExpense = new Decimal(0);
    for (const p of cashFlowSeries) {
      totalIncome = totalIncome.plus(new Decimal(p.incomeStr));
      totalExpense = totalExpense.plus(new Decimal(p.expenseStr));
    }

    const netCashFlow = totalIncome.minus(totalExpense);
    return {
      totalCashStr: totalCash.isZero() ? '0' : totalCash.toFixed(),
      totalIncomeStr: totalIncome.isZero() ? '0' : totalIncome.toFixed(),
      totalExpenseStr: totalExpense.isZero() ? '0' : totalExpense.toFixed(),
      netCashFlowStr: netCashFlow.isZero() ? '0' : netCashFlow.toFixed(),
      netIsNegative: netCashFlow.isNegative() && !netCashFlow.isZero(),
    };
  }, [bucketSeries, cashFlowSeries]);

  const hasAnyCashInBucket = bucketSeries.some((b) => b.amountStr !== '0');

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <TrendingUp className="h-5 w-5 text-primary" />
            Báo cáo &amp; Biểu đồ tài chính
          </h2>
          <p className="text-sm text-muted-foreground">
            Tính toán trực tiếp bằng <code className="font-mono text-xs">decimal.js</code> · Nguồn:
            CALCULATED · Không cộng trộn các tiền tệ khác nhau.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeCurrency}
            onChange={(e) => setSelectedCurrency(e.target.value)}
            aria-label="Chọn tiền tệ báo cáo"
            className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            {(currencies.length > 0 ? currencies : [activeCurrency]).map((ccy) => (
              <option key={ccy} value={ccy}>
                {ccy}
              </option>
            ))}
          </select>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Chọn tháng phân tích cơ cấu chi tiêu"
            className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          />
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới
          </Button>
        </div>
      </div>

      {totalTxns > transactions.length && (
        <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Đang tổng hợp từ {transactions.length} giao dịch gần nhất (trên tổng số {totalTxns} giao
            dịch). Báo cáo tổng hợp server-side đầy đủ sẽ có ở Chặng 3.
          </span>
        </div>
      )}

      {status === 'loading' && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải dữ liệu báo cáo...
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

      {status === 'ready' && (
        <>
          {/* KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Tổng tiền mặt ({activeCurrency})</CardDescription>
                <CardTitle className="text-xl">
                  {formatMoney(kpi.totalCashStr, activeCurrency)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[11px] text-muted-foreground">
                Từ tài khoản đang hoạt động · Nguồn: CALCULATED
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Thu nhập (+)</CardDescription>
                <CardTitle className="text-xl text-primary">
                  +{formatMoney(kpi.totalIncomeStr, activeCurrency)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[11px] text-muted-foreground">
                Loại trừ gốc chuyển khoản nội bộ
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Chi tiêu gồm phí (-)</CardDescription>
                <CardTitle className="text-xl text-destructive">
                  -{formatMoney(kpi.totalExpenseStr, activeCurrency)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[11px] text-muted-foreground">
                Bao gồm phí chuyển khoản &amp; phí giao dịch
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Dòng tiền ròng</CardDescription>
                <CardTitle
                  className={`text-xl ${
                    kpi.netIsNegative ? 'text-destructive' : 'text-primary'
                  }`}
                >
                  {kpi.netIsNegative || kpi.netCashFlowStr === '0' ? '' : '+'}
                  {formatMoney(kpi.netCashFlowStr, activeCurrency)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[11px] text-muted-foreground">
                {kpi.netIsNegative ? '▼ Chi vượt thu' : '▲ Thặng dư dòng tiền'}
              </CardContent>
            </Card>
          </div>

          {/* Chart 1: Monthly Cash Flow */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Dòng tiền Thu vs Chi theo tháng ({activeCurrency})
                </CardTitle>
                <CardDescription className="mt-1">
                  Tự động loại trừ gốc chuyển khoản nội bộ và cộng phí chuyển khoản vào Chi tiêu
                  (chuẩn GF-01).
                </CardDescription>
              </div>
              <ViewToggle view={cashFlowView} onChange={setCashFlowView} />
            </CardHeader>
            <CardContent>
              {cashFlowSeries.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Chưa có giao dịch Thu/Chi nào bằng tiền tệ {activeCurrency}.
                </p>
              ) : cashFlowView === 'chart' ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={cashFlowSeries}
                      margin={{ top: 10, right: 16, left: 16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                        width={90}
                      />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const row = payload[0]?.payload as (typeof cashFlowSeries)[number];
                          return (
                            <div className="rounded-md border border-border bg-card p-3 text-xs shadow-md">
                              <p className="mb-1.5 font-semibold">Tháng {label}</p>
                              <p className="text-primary">
                                Thu nhập (+): {formatMoney(row.incomeStr, activeCurrency)}
                              </p>
                              <p className="text-destructive">
                                Chi tiêu (-): {formatMoney(row.expenseStr, activeCurrency)}
                              </p>
                              <p className="mt-1 border-t border-border pt-1 font-medium">
                                Ròng: {formatMoney(row.netStr, activeCurrency)}
                                {row.savingsRatePct !== null
                                  ? ` (${formatPercent(row.savingsRatePct)})`
                                  : ''}
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Legend />
                      <Bar
                        dataKey="incomeChart"
                        name="Thu nhập (+)"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="expenseChart"
                        name="Chi tiêu gồm phí (-)"
                        fill="#ef4444"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="p-2.5">Tháng</th>
                        <th className="p-2.5 text-right">Thu nhập (+)</th>
                        <th className="p-2.5 text-right">Chi tiêu gồm phí (-)</th>
                        <th className="p-2.5 text-right">Dòng tiền ròng</th>
                        <th className="p-2.5 text-right">Tỷ lệ tiết kiệm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {cashFlowSeries.map((row) => (
                        <tr key={row.month}>
                          <td className="p-2.5 font-medium">{row.month}</td>
                          <td className="p-2.5 text-right text-primary">
                            +{formatMoney(row.incomeStr, activeCurrency)}
                          </td>
                          <td className="p-2.5 text-right text-destructive">
                            -{formatMoney(row.expenseStr, activeCurrency)}
                          </td>
                          <td className="p-2.5 text-right font-semibold">
                            {formatMoney(row.netStr, activeCurrency)}
                          </td>
                          <td className="p-2.5 text-right">
                            {row.savingsRatePct !== null
                              ? formatPercent(row.savingsRatePct)
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Chart 2: Category Expense Breakdown */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <PieChartIcon className="h-4 w-4 text-primary" />
                    Cơ cấu Chi tiêu ({selectedMonth})
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Tỷ trọng từng danh mục chi tiêu (`EXPENSE`) trong tháng đã chọn.
                  </CardDescription>
                </div>
                <ViewToggle view={categoryView} onChange={setCategoryView} />
              </CardHeader>
              <CardContent>
                {categoryBreakdown.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Không có giao dịch chi tiêu nào trong tháng {selectedMonth} ({activeCurrency}).
                  </p>
                ) : categoryView === 'chart' ? (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryBreakdown}
                          dataKey="amountChart"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={92}
                          paddingAngle={2}
                        >
                          {categoryBreakdown.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const row = payload[0]?.payload as (typeof categoryBreakdown)[number];
                            return (
                              <div className="rounded-md border border-border bg-card p-3 text-xs shadow-md">
                                <p className="font-semibold">{row.name}</p>
                                <p className="mt-1">
                                  {formatMoney(row.amountStr, activeCurrency)} (
                                  {formatPercent(row.sharePct)})
                                </p>
                              </div>
                            );
                          }}
                        />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                        <tr>
                          <th className="p-2.5">Danh mục</th>
                          <th className="p-2.5 text-right">Số tiền</th>
                          <th className="p-2.5 text-right">Tỷ trọng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {categoryBreakdown.map((row) => (
                          <tr key={row.name}>
                            <td className="p-2.5 font-medium">{row.name}</td>
                            <td className="p-2.5 text-right">
                              {formatMoney(row.amountStr, activeCurrency)}
                            </td>
                            <td className="p-2.5 text-right">{formatPercent(row.sharePct)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Chart 3: 3-Bucket Allocation */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Phân bổ 3 Vùng vốn thực tế ({activeCurrency})
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Số dư tiền mặt thực tế từ tài khoản đang hoạt động (`financial_accounts`).
                  </CardDescription>
                </div>
                <ViewToggle view={bucketView} onChange={setBucketView} />
              </CardHeader>
              <CardContent>
                {!hasAnyCashInBucket ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Chưa có số dư tiền mặt nào bằng {activeCurrency}.
                  </p>
                ) : bucketView === 'chart' ? (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={bucketSeries}
                        layout="vertical"
                        margin={{ top: 10, right: 20, left: 20, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={130}
                          tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const row = payload[0]?.payload as (typeof bucketSeries)[number];
                            return (
                              <div className="rounded-md border border-border bg-card p-3 text-xs shadow-md">
                                <p className="font-semibold">{row.label}</p>
                                <p className="mt-1">
                                  {formatMoney(row.amountStr, activeCurrency)} (
                                  {formatPercent(row.sharePct)})
                                </p>
                                <p className="mt-1 text-muted-foreground">{row.ruleNote}</p>
                              </div>
                            );
                          }}
                        />
                        <Bar dataKey="amountChart" name="Số dư" radius={[0, 4, 4, 0]}>
                          {bucketSeries.map((entry, idx) => (
                            <Cell
                              key={entry.bucket}
                              fill={BUCKET_COLORS[idx % BUCKET_COLORS.length]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                        <tr>
                          <th className="p-2.5">Vùng vốn</th>
                          <th className="p-2.5 text-right">Số dư</th>
                          <th className="p-2.5 text-right">Tỷ trọng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {bucketSeries.map((row) => (
                          <tr key={row.bucket}>
                            <td className="p-2.5">
                              <p className="font-medium">{row.label}</p>
                              <p className="text-[11px] text-muted-foreground">{row.ruleNote}</p>
                            </td>
                            <td className="p-2.5 text-right font-semibold">
                              {formatMoney(row.amountStr, activeCurrency)}
                            </td>
                            <td className="p-2.5 text-right">
                              <Badge variant="secondary">{formatPercent(row.sharePct)}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
