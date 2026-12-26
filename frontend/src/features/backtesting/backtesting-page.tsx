import {
  BACKTESTING_HYPOTHETICAL_DISCLAIMER,
  formatMoney,
  type BacktestHealthDto,
  type BacktestResultDto,
  type BacktestStrategyType,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  FlaskConical,
  Info,
  LineChart as LineChartIcon,
  Loader2,
  Play,
  Table2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const SYMBOLS = ['VNINDEX', 'FPT', 'VCB', 'HPG', 'VNM', 'SPY', 'BTC-USD', 'XAU-USD'] as const;

export function BacktestingPage() {
  const [health, setHealth] = useState<BacktestHealthDto | null>(null);
  const [runs, setRuns] = useState<BacktestResultDto[]>([]);
  const [selectedRun, setSelectedRun] = useState<BacktestResultDto | null>(null);

  const [symbol, setSymbol] = useState('FPT');
  const [strategyType, setStrategyType] = useState<BacktestStrategyType>('SMA_CROSSOVER');
  const [days, setDays] = useState(60);
  const [initialCapital, setInitialCapital] = useState('100000000');
  const [feePct, setFeePct] = useState('0.15');
  const [slippagePct, setSlippagePct] = useState('0.05');
  const [fastWindow, setFastWindow] = useState(5);
  const [slowWindow, setSlowWindow] = useState(15);
  const [meanRevDropPct, setMeanRevDropPct] = useState('1.5');
  const [chartMode, setChartMode] = useState<'chart' | 'table'>('chart');

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [h, r] = await Promise.all([
        apiFetch<BacktestHealthDto>('/backtesting/health'),
        apiFetch<BacktestResultDto[]>('/backtesting/runs'),
      ]);
      setHealth(h);
      setRuns(r);
      if (r.length > 0 && !selectedRun) {
        setSelectedRun(r[0]!);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải dữ liệu backtesting.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedRun]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRun = async (e: FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<BacktestResultDto>('/backtesting/run', {
        method: 'POST',
        body: JSON.stringify({
          symbol,
          strategyType,
          days,
          initialCapital,
          feePct,
          slippagePct,
          fastWindow,
          slowWindow,
          meanReversionDropPct: meanRevDropPct,
        }),
      });
      setSelectedRun(res);
      setRuns((prev) => [res, ...prev.slice(0, 19)]);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Chạy backtesting thất bại.');
    } finally {
      setRunning(false);
    }
  };

  const chartData = useMemo(() => {
    if (!selectedRun) return [];
    return selectedRun.equityCurve.map((p) => ({
      date: p.date,
      equity: p.equity,
      drawdownPct: p.drawdownPct,
      equityChart: new Decimal(p.equity).toNumber(),
    }));
  }, [selectedRun]);

  return (
    <div className="space-y-6">
      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
              <Info className="h-4 w-4 shrink-0 text-amber-500" />
              <span>{BACKTESTING_HYPOTHETICAL_DISCLAIMER}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="warning">HYPOTHETICAL</Badge>
              <Badge variant={health?.pythonAvailable ? 'default' : 'secondary'}>
                Engine: {health?.activeDefaultEngine ?? 'TS_FALLBACK'}
              </Badge>
              <span>
                {health?.pythonAvailable
                  ? 'Python FastAPI sidecar đang hoạt động (decimal.Decimal).'
                  : 'Python sidecar chưa bật — tự động dùng bản gương TS_FALLBACK (decimal.js).'}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {errorMsg && (
        <Card className="border-destructive/50">
          <CardContent className="flex items-center gap-2 pt-5 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </CardContent>
        </Card>
      )}

      {/* Runner Form */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-primary" />
            Thiết lập mô phỏng chiến lược
          </CardTitle>
          <CardDescription>
            Long-only, không margin/leverage, tính phí & trượt giá bằng số học chính xác (Decimal).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRun} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Mã kiểm thử</label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              >
                {SYMBOLS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Chiến lược</label>
              <select
                value={strategyType}
                onChange={(e) => setStrategyType(e.target.value as BacktestStrategyType)}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              >
                <option value="SMA_CROSSOVER">SMA Crossover</option>
                <option value="MEAN_REVERSION">Mean Reversion</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Số phiên lịch sử</label>
              <select
                value={days}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '30') setDays(30);
                  else if (val === '60') setDays(60);
                  else if (val === '90') setDays(90);
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              >
                <option value={30}>30 phiên</option>
                <option value={60}>60 phiên</option>
                <option value={90}>90 phiên</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Vốn giả định ban đầu</label>
              <input
                type="text"
                value={initialCapital}
                onChange={(e) => setInitialCapital(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 font-mono text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Phí giao dịch (%)</label>
              <input
                type="text"
                value={feePct}
                onChange={(e) => setFeePct(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 font-mono text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Trượt giá giả định (%)</label>
              <input
                type="text"
                value={slippagePct}
                onChange={(e) => setSlippagePct(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 font-mono text-sm"
              />
            </div>

            {strategyType === 'SMA_CROSSOVER' ? (
              <>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">SMA nhanh (fastWindow)</label>
                  <select
                    value={fastWindow}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '2') setFastWindow(2);
                      else if (v === '3') setFastWindow(3);
                      else if (v === '5') setFastWindow(5);
                      else if (v === '8') setFastWindow(8);
                      else if (v === '10') setFastWindow(10);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  >
                    <option value={2}>2 phiên</option>
                    <option value={3}>3 phiên</option>
                    <option value={5}>5 phiên</option>
                    <option value={8}>8 phiên</option>
                    <option value={10}>10 phiên</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">SMA chậm (slowWindow)</label>
                  <select
                    value={slowWindow}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '10') setSlowWindow(10);
                      else if (v === '15') setSlowWindow(15);
                      else if (v === '20') setSlowWindow(20);
                      else if (v === '30') setSlowWindow(30);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  >
                    <option value={10}>10 phiên</option>
                    <option value={15}>15 phiên</option>
                    <option value={20}>20 phiên</option>
                    <option value={30}>30 phiên</option>
                  </select>
                </div>
              </>
            ) : (
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Ngưỡng giảm dưới MA (%)</label>
                <input
                  type="text"
                  value={meanRevDropPct}
                  onChange={(e) => setMeanRevDropPct(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 font-mono text-sm"
                />
              </div>
            )}

            <div className="flex items-end sm:col-span-2 lg:col-span-4">
              <Button type="submit" disabled={running}>
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Chạy Backtesting
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {loading && !selectedRun ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải lịch sử mô phỏng...
        </div>
      ) : (
        selectedRun && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    Kết quả mô phỏng: {selectedRun.symbol} ({selectedRun.strategyType})
                  </CardTitle>
                  <CardDescription>
                    Nguồn engine: <strong>{selectedRun.engineSource}</strong> · Nhãn: HYPOTHETICAL ·{' '}
                    {new Date(selectedRun.createdAt).toLocaleString('vi-VN')}
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setChartMode(chartMode === 'chart' ? 'table' : 'chart')}
                >
                  {chartMode === 'chart' ? (
                    <>
                      <Table2 className="h-4 w-4" /> Bảng số liệu
                    </>
                  ) : (
                    <>
                      <LineChartIcon className="h-4 w-4" /> Biểu đồ
                    </>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <div className="rounded-md border border-border p-3">
                  <p className="text-[11px] text-muted-foreground">Vốn cuối kỳ</p>
                  <p className="mt-1 font-mono text-sm font-bold">
                    {formatMoney(selectedRun.finalEquity, 'VND')}
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-[11px] text-muted-foreground">Tổng lợi suất</p>
                  <p className="mt-1 font-mono text-sm font-bold">
                    {new Decimal(selectedRun.totalReturnPct).toFixed(2, Decimal.ROUND_HALF_UP)}%
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-[11px] text-muted-foreground">Max Drawdown</p>
                  <p className="mt-1 font-mono text-sm font-bold text-rose-500">
                    {new Decimal(selectedRun.maxDrawdownPct).toFixed(2, Decimal.ROUND_HALF_UP)}%
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-[11px] text-muted-foreground">Win Rate</p>
                  <p className="mt-1 font-mono text-sm font-bold">
                    {new Decimal(selectedRun.winRatePct).toFixed(2, Decimal.ROUND_HALF_UP)}%
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-[11px] text-muted-foreground">Số lệnh / Profit Factor</p>
                  <p className="mt-1 font-mono text-sm font-bold">
                    {selectedRun.totalTrades} / {selectedRun.profitFactor ?? 'N/A'}
                  </p>
                </div>
              </div>

              {chartMode === 'chart' ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} width={80} />
                      <Tooltip
                        formatter={(
                          value: unknown,
                          _name: string | number | undefined,
                          item: { payload?: (typeof chartData)[number] },
                        ) => [
                          item?.payload ? formatMoney(item.payload.equity, 'VND') : String(value ?? ''),
                          'Equity (Giả định)',
                        ]}
                      />
                      <Line
                        type="monotone"
                        dataKey="equityChart"
                        stroke="#2563eb"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border text-left text-muted-foreground">
                        <th className="py-2 pr-3">Ngày</th>
                        <th className="py-2 pr-3 text-right">Equity giả định</th>
                        <th className="py-2 pr-3 text-right">Drawdown %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chartData.map((row) => (
                        <tr key={row.date} className="border-b border-border/50 font-mono">
                          <td className="py-1.5 pr-3">{row.date}</td>
                          <td className="py-1.5 pr-3 text-right">
                            {formatMoney(row.equity, 'VND')}
                          </td>
                          <td className="py-1.5 pr-3 text-right">
                            {new Decimal(row.drawdownPct).toFixed(2, Decimal.ROUND_HALF_UP)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Trades table */}
              {selectedRun.trades.length > 0 && (
                <div className="overflow-x-auto">
                  <p className="mb-2 text-xs font-semibold">Danh sách lệnh mô phỏng</p>
                  <table className="w-full min-w-[680px] border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border text-left text-muted-foreground">
                        <th className="py-2 pr-3">Ngày vào</th>
                        <th className="py-2 pr-3">Ngày ra</th>
                        <th className="py-2 pr-3 text-right">Giá vào</th>
                        <th className="py-2 pr-3 text-right">Giá ra</th>
                        <th className="py-2 pr-3 text-right">KL</th>
                        <th className="py-2 pr-3 text-right">Phí</th>
                        <th className="py-2 pr-3 text-right">Net P&L</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedRun.trades.map((t, idx) => (
                        <tr key={`${t.entryDate}-${idx}`} className="border-b border-border/50 font-mono">
                          <td className="py-1.5 pr-3">{t.entryDate}</td>
                          <td className="py-1.5 pr-3">{t.exitDate}</td>
                          <td className="py-1.5 pr-3 text-right">{t.entryPrice}</td>
                          <td className="py-1.5 pr-3 text-right">{t.exitPrice}</td>
                          <td className="py-1.5 pr-3 text-right">{t.quantity}</td>
                          <td className="py-1.5 pr-3 text-right">{t.feesPaid}</td>
                          <td className="py-1.5 pr-3 text-right">{t.netPnl}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )
      )}

      {/* History */}
      {runs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Lịch sử chạy Backtesting</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-3">Thời điểm</th>
                  <th className="py-2 pr-3">Mã</th>
                  <th className="py-2 pr-3">Chiến lược</th>
                  <th className="py-2 pr-3">Engine</th>
                  <th className="py-2 pr-3 text-right">Lợi suất %</th>
                  <th className="py-2 pr-3 text-right">Max DD %</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedRun(r)}
                    className={`cursor-pointer border-b border-border/50 hover:bg-accent/50 ${
                      selectedRun?.id === r.id ? 'bg-accent' : ''
                    }`}
                  >
                    <td className="py-1.5 pr-3">{new Date(r.createdAt).toLocaleString('vi-VN')}</td>
                    <td className="py-1.5 pr-3 font-semibold">{r.symbol}</td>
                    <td className="py-1.5 pr-3">{r.strategyType}</td>
                    <td className="py-1.5 pr-3">
                      <Badge variant="secondary" className="text-[10px]">
                        {r.engineSource}
                      </Badge>
                    </td>
                    <td className="py-1.5 pr-3 text-right font-mono">
                      {new Decimal(r.totalReturnPct).toFixed(2, Decimal.ROUND_HALF_UP)}%
                    </td>
                    <td className="py-1.5 pr-3 text-right font-mono">
                      {new Decimal(r.maxDrawdownPct).toFixed(2, Decimal.ROUND_HALF_UP)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
