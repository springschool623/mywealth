import {
  formatMoney,
  formatPercent,
  type DashboardSummaryDto,
  type NetWorthSnapshotDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  BarChart3,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Table2,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/features/auth/auth-context';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [history, setHistory] = useState<NetWorthSnapshotDto[]>([]);
  const [currency, setCurrency] = useState(user?.settings.reportingCurrency ?? 'VND');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [historyView, setHistoryView] = useState<'chart' | 'table'>('chart');

  const loadDashboard = useCallback(async () => {
    setStatus('loading');
    setErrorMsg(null);
    try {
      const [sum, hist] = await Promise.all([
        apiFetch<DashboardSummaryDto>(`/dashboard/summary?currency=${currency}`),
        apiFetch<NetWorthSnapshotDto[]>(
          `/dashboard/net-worth-history?range=6m&currency=${currency}`,
        ),
      ]);
      setSummary(sum);
      setHistory(hist);
      setStatus('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'Không thể tải dữ liệu Dashboard Net Worth.',
      );
      setStatus('error');
    }
  }, [currency]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const chartData = useMemo(
    () =>
      history.map((h) => ({
        ...h,
        netWorthChart: new Decimal(h.netWorth).toNumber(),
      })),
    [history],
  );

  const downloadExport = async (url: string, filename: string) => {
    const res = await fetch(`${API_BASE_URL}${url}`, { credentials: 'include' });
    if (!res.ok) return;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objUrl;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(objUrl);
  };

  if (status === 'loading') {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Đang tổng hợp Net Worth SSOT...
      </div>
    );
  }

  if (status === 'error' || !summary) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-3 pt-5">
          <span className="flex items-center gap-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4" />
            {errorMsg ?? 'Không có dữ liệu'}
          </span>
          <Button variant="outline" size="sm" onClick={() => void loadDashboard()}>
            Thử lại
          </Button>
        </CardContent>
      </Card>
    );
  }

  const ccy = summary.reportingCurrency;
  const buckets = [
    {
      label: 'Quỹ khẩn cấp & Chi tiêu',
      item: summary.capitalBuckets.EMERGENCY_SPENDING,
      note: 'Bất khả xâm phạm đối với Trading',
      to: '/accounts',
    },
    {
      label: 'Đầu tư dài hạn',
      item: summary.capitalBuckets.LONG_TERM_INVESTMENT,
      note: 'Bao gồm danh mục đầu tư Chặng 3',
      to: '/accounts',
    },
    {
      label: 'Vốn học Trading',
      item: summary.capitalBuckets.TRADING,
      note: 'Tách biệt hoàn toàn với lệnh PAPER',
      to: '/accounts',
    },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">
            <ShieldCheck className="h-3 w-3" />
            Net Worth SSOT · {summary.source}
          </Badge>
          <span className="text-xs text-muted-foreground">Chốt ngày: {summary.asOfDate}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-24">
            <Select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              aria-label="Tiền tệ báo cáo"
            >
              <option value="VND">VND</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="SGD">SGD</option>
              <option value="JPY">JPY</option>
            </Select>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadDashboard()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void downloadExport(
                '/exports/csv?module=transactions',
                `mywealth-transactions-${summary.asOfDate}.csv`,
              )
            }
          >
            <Download className="h-3.5 w-3.5" />
            CSV Giao dịch
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void downloadExport('/exports/full-json', `mywealth-backup-${summary.asOfDate}.json`)
            }
          >
            <Download className="h-3.5 w-3.5" />
            Full JSON
          </Button>
        </div>
      </div>

      {summary.warnings.length > 0 && (
        <div className="space-y-2">
          {summary.warnings.map((w, idx) => (
            <Alert key={`${w.code}-${idx}`} variant="warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <AlertDescription>
                <strong>[{w.code}]</strong> {w.message}
              </AlertDescription>
            </Alert>
          ))}
        </div>
      )}

      {/* Hero KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-primary/40">
          <CardHeader className="pb-2">
            <CardDescription>Tài sản ròng (Net Worth)</CardDescription>
            <CardTitle className="text-2xl text-primary">
              {formatMoney(summary.netWorth, ccy)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-muted-foreground">
            Tổng tài sản − Tổng nợ phải trả
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tổng tài sản</CardDescription>
            <CardTitle className="text-xl">{formatMoney(summary.totalAssets, ccy)}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5 text-[11px] text-muted-foreground">
            <p>Tiền mặt: {formatMoney(summary.breakdown.cashTotal, ccy)}</p>
            <p>Thủ công: {formatMoney(summary.breakdown.manualAssetsTotal, ccy)}</p>
            <p>Danh mục đầu tư: {formatMoney(summary.breakdown.portfolioTotal, ccy)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tổng nợ phải trả</CardDescription>
            <CardTitle className="text-xl text-destructive">
              {formatMoney(summary.totalLiabilities, ccy)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-muted-foreground">
            <Link to="/assets" className="underline hover:text-foreground">
              Xem chi tiết nợ phải trả →
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Quỹ khẩn cấp (tháng chi tiêu)</CardDescription>
            <CardTitle className="text-xl">
              {summary.emergencyFundMonths !== null
                ? `${summary.emergencyFundMonths} tháng`
                : 'Chưa đủ dữ liệu'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[11px] text-muted-foreground">
            Dựa trên chi tiêu TB 3 tháng gần nhất
          </CardContent>
        </Card>
      </div>

      {/* 3-Bucket Allocation */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Phân bổ 3 Vùng vốn ({ccy})</h2>
          <Link to="/reports">
            <Button variant="outline" size="sm">
              <BarChart3 className="h-3.5 w-3.5" />
              Mở Báo cáo chi tiết
            </Button>
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {buckets.map((b) => (
            <Card key={b.label}>
              <CardHeader className="pb-2">
                <CardTitle>{b.label}</CardTitle>
                <CardDescription>{b.note}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{formatMoney(b.item.amount, ccy)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tỷ trọng trên Tổng tài sản: <strong>{formatPercent(b.item.sharePct)}</strong>
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Cash Flow & History */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Dòng tiền tháng {summary.monthlyCashFlow.month}</CardTitle>
            <CardDescription>Đã loại trừ gốc chuyển khoản nội bộ (GF-01).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Thu nhập (+):</span>
              <strong className="text-primary">
                +{formatMoney(summary.monthlyCashFlow.income, ccy)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Chi tiêu gồm phí (-):</span>
              <strong className="text-destructive">
                -{formatMoney(summary.monthlyCashFlow.expense, ccy)}
              </strong>
            </div>
            <div className="flex justify-between border-t border-border pt-2">
              <span className="text-muted-foreground">Tỷ lệ tiết kiệm:</span>
              <strong>
                {summary.monthlyCashFlow.savingsRatePct !== null
                  ? formatPercent(summary.monthlyCashFlow.savingsRatePct)
                  : '—'}
              </strong>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Lịch sử Net Worth (6 tháng)
              </CardTitle>
              <CardDescription>Tự động lưu snapshot mỗi lần mở Dashboard.</CardDescription>
            </div>
            <div className="flex rounded-md bg-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setHistoryView('chart')}
                className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 font-medium ${
                  historyView === 'chart'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Biểu đồ
              </button>
              <button
                type="button"
                onClick={() => setHistoryView('table')}
                className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-1 font-medium ${
                  historyView === 'table'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Bảng
              </button>
            </div>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Chưa có dữ liệu lịch sử.
              </p>
            ) : historyView === 'chart' ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="snapshotDate"
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                      width={88}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0]?.payload as NetWorthSnapshotDto;
                        return (
                          <div className="rounded-md border border-border bg-card p-2.5 text-xs shadow-md">
                            <p className="font-semibold">{row.snapshotDate}</p>
                            <p className="text-primary">
                              Net Worth: {formatMoney(row.netWorth, ccy)}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="netWorthChart"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <Table className="min-w-[540px] text-xs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Ngày</TableHead>
                    <TableHead className="text-right">Tiền mặt</TableHead>
                    <TableHead className="text-right">Thủ công</TableHead>
                    <TableHead className="text-right">Đầu tư</TableHead>
                    <TableHead className="text-right">Nợ</TableHead>
                    <TableHead className="text-right">Net Worth</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((row) => (
                    <TableRow key={row.snapshotDate}>
                      <TableCell className="whitespace-nowrap">{row.snapshotDate}</TableCell>
                      <TableCell className="text-right font-mono">
                        {formatMoney(row.cashTotal, ccy)}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatMoney(row.manualAssetsTotal, ccy)}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatMoney(row.portfolioTotal, ccy)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-destructive">
                        {formatMoney(row.liabilitiesTotal, ccy)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-primary">
                        {formatMoney(row.netWorth, ccy)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
