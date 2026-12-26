import {
  formatMoney,
  type MarketCandlesResponseDto,
  type MarketCategory,
  type MarketDailyDigestDto,
  type MarketSyncResponseDto,
  type MarketTrendItemDto,
  type MarketTrendsResponseDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Info,
  LineChart as LineChartIcon,
  Loader2,
  Minus,
  RefreshCw,
  Search,
  Table2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { MarketSyncPanel } from '@/features/market/market-sync-panel';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const MARKET_FILTERS: readonly { value: 'ALL' | MarketCategory; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'VN', label: 'Việt Nam' },
  { value: 'US', label: 'Hoa Kỳ' },
  { value: 'CRYPTO', label: 'Crypto' },
  { value: 'COMMODITY', label: 'Hàng hóa' },
];

const RANGE_OPTIONS = [14, 30, 60] as const;

function formatSignedPct(raw: string): string {
  const d = new Decimal(raw);
  return `${d.gte(0) ? '+' : ''}${d.toFixed(2, Decimal.ROUND_HALF_UP)}%`;
}

function DirectionBadge({ item }: { item: MarketTrendItemDto }) {
  if (item.direction === 'UP') {
    return (
      <Badge variant="default" className="gap-1 whitespace-nowrap">
        <TrendingUp className="h-3 w-3" /> Tăng
      </Badge>
    );
  }
  if (item.direction === 'DOWN') {
    return (
      <Badge variant="destructive" className="gap-1 whitespace-nowrap">
        <TrendingDown className="h-3 w-3" /> Giảm
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="gap-1 whitespace-nowrap">
      <Minus className="h-3 w-3" /> Đi ngang
    </Badge>
  );
}

export function MarketPage() {
  const [trends, setTrends] = useState<MarketTrendsResponseDto | null>(null);
  const [digest, setDigest] = useState<MarketDailyDigestDto | null>(null);
  const [candlesData, setCandlesData] = useState<MarketCandlesResponseDto | null>(null);

  const [marketFilter, setMarketFilter] = useState<'ALL' | MarketCategory>('ALL');
  const [search, setSearch] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('VNINDEX');
  const [days, setDays] = useState<(typeof RANGE_OPTIONS)[number]>(30);
  const [chartMode, setChartMode] = useState<'chart' | 'table'>('chart');

  const [loading, setLoading] = useState(true);
  const [loadingCandles, setLoadingCandles] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      if (marketFilter !== 'ALL') qs.set('market', marketFilter);
      if (search.trim()) qs.set('search', search.trim());
      const queryStr = qs.toString() ? `?${qs.toString()}` : '';

      const [trendsRes, digestRes] = await Promise.all([
        apiFetch<MarketTrendsResponseDto>(`/market/trends${queryStr}`),
        apiFetch<MarketDailyDigestDto>('/market/daily-digest'),
      ]);
      setTrends(trendsRes);
      setDigest(digestRes);

      if (
        trendsRes.items.length > 0 &&
        !trendsRes.items.some((i) => i.symbol === selectedSymbol)
      ) {
        setSelectedSymbol(trendsRes.items[0]!.symbol);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải xu hướng thị trường.',
      );
    } finally {
      setLoading(false);
    }
  }, [marketFilter, search, selectedSymbol]);

  const loadCandles = useCallback(async (symbol: string, rangeDays: number) => {
    if (!symbol) return;
    setLoadingCandles(true);
    try {
      const res = await apiFetch<MarketCandlesResponseDto>(
        `/market/instruments/${encodeURIComponent(symbol)}/candles?days=${rangeDays}`,
      );
      setCandlesData(res);
    } catch {
      setCandlesData(null);
    } finally {
      setLoadingCandles(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadCandles(selectedSymbol, days);
  }, [selectedSymbol, days, loadCandles]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncNotice(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch<MarketSyncResponseDto>('/market/sync', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setSyncNotice(
        `Đã đồng bộ ${res.syncedSymbols.length} mã (${res.candlesUpserted} nến) · Nguồn: ${res.source}.`,
      );
      await loadOverview();
      await loadCandles(selectedSymbol, days);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Đồng bộ dữ liệu thị trường thất bại.',
      );
    } finally {
      setSyncing(false);
    }
  };

  const chartData = useMemo(() => {
    if (!candlesData) return [];
    return candlesData.candles.map((c) => ({
      date: c.date,
      close: c.close,
      sma5: c.sma5,
      sma20: c.sma20,
      open: c.open,
      high: c.high,
      low: c.low,
      volume: c.volume,
      closeChart: new Decimal(c.close).toNumber(),
      sma5Chart: c.sma5 !== null ? new Decimal(c.sma5).toNumber() : null,
      sma20Chart: c.sma20 !== null ? new Decimal(c.sma20).toNumber() : null,
    }));
  }, [candlesData]);

  const activeSource = trends?.source ?? digest?.source ?? 'LOCAL_FALLBACK';
  const activeAsOf = trends?.asOf ?? digest?.asOf ?? '';
  const isFallback = Boolean(trends?.isFallback || digest?.isFallback);

  return (
    <div className="min-w-0 space-y-6">
      {/* Educational disclaimer & metadata banner */}
      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
              <Info className="h-4 w-4 shrink-0 text-amber-500" />
              <span>
                {trends?.disclaimer ??
                  'Thông tin tham khảo học tập — không phải khuyến nghị mua/bán cá nhân hóa.'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary">READ-ONLY</Badge>
              <Badge variant="secondary">Nguồn: {activeSource}</Badge>
              {isFallback && <Badge variant="destructive">FALLBACK</Badge>}
              {activeAsOf && <span>Cập nhật (asOf): {new Date(activeAsOf).toLocaleString('vi-VN')}</span>}
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={syncing}
            onClick={() => void handleSync()}
          >
            {syncing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Đồng bộ dữ liệu
          </Button>
        </CardContent>
      </Card>

      {syncNotice && (
        <div className="rounded-md border border-border bg-muted/40 px-4 py-2 text-xs text-foreground">
          {syncNotice}
        </div>
      )}

      {errorMsg && (
        <Card className="border-destructive/50">
          <CardContent className="flex items-center justify-between gap-3 pt-5 text-sm text-destructive">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              {errorMsg}
            </span>
            <Button variant="outline" size="sm" onClick={() => void loadOverview()}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      )}

      {loading && !trends ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải xu hướng thị trường & bản tin ngày...
        </div>
      ) : (
        <>
          {/* Daily Digest */}
          {digest && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Đánh giá mỗi ngày (Daily Digest)</CardTitle>
                    <CardDescription>
                      Tổng hợp thống kê khách quan ngày {digest.digestDate} · Không chứa khuyến nghị mua/bán
                    </CardDescription>
                  </div>
                  <Badge variant="secondary">CALCULATED · {digest.source}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-md border border-border p-3">
                    <p className="text-xs text-muted-foreground">Độ rộng thị trường</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-sm font-semibold">
                      <span className="flex items-center gap-1 text-emerald-500">
                        <ArrowUpRight className="h-4 w-4" /> {digest.marketBreadth.up} Tăng
                      </span>
                      <span className="flex items-center gap-1 text-rose-500">
                        <ArrowDownRight className="h-4 w-4" /> {digest.marketBreadth.down} Giảm
                      </span>
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <Minus className="h-4 w-4" /> {digest.marketBreadth.flat} Đi ngang
                      </span>
                    </div>
                  </div>

                  <div className="rounded-md border border-border p-3">
                    <p className="text-xs text-muted-foreground">Biến động bình quân</p>
                    <p
                      className={`mt-2 text-lg font-bold ${
                        new Decimal(digest.avgChangePct).gt(0)
                          ? 'text-emerald-500'
                          : new Decimal(digest.avgChangePct).lt(0)
                            ? 'text-rose-500'
                            : 'text-foreground'
                      }`}
                    >
                      {formatSignedPct(digest.avgChangePct)}
                    </p>
                  </div>

                  <div className="rounded-md border border-border p-3">
                    <p className="text-xs text-muted-foreground">Tăng mạnh nhất phiên</p>
                    {digest.topGainer ? (
                      <p className="mt-2 text-sm font-bold text-emerald-500">
                        {digest.topGainer.symbol} ({formatSignedPct(digest.topGainer.changePct)})
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-muted-foreground">—</p>
                    )}
                  </div>

                  <div className="rounded-md border border-border p-3">
                    <p className="text-xs text-muted-foreground">Giảm mạnh nhất phiên</p>
                    {digest.topLoser ? (
                      <p className="mt-2 text-sm font-bold text-rose-500">
                        {digest.topLoser.symbol} ({formatSignedPct(digest.topLoser.changePct)})
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-muted-foreground">—</p>
                    )}
                  </div>
                </div>

                <p className="text-sm text-foreground">{digest.summaryText}</p>
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  {digest.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Trends table + filters */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Xu hướng thị trường</CardTitle>
                  <CardDescription>
                    Chọn một mã để xem biểu đồ tăng/giảm OHLCV, SMA5, SMA20 và độ biến động.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Tìm mã..."
                      className="h-8 rounded-md border border-input bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {MARKET_FILTERS.map((f) => (
                      <Button
                        key={f.value}
                        size="sm"
                        variant={marketFilter === f.value ? 'default' : 'outline'}
                        onClick={() => setMarketFilter(f.value)}
                      >
                        {f.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="w-full overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3">Mã</th>
                    <th className="py-2 pr-3">Nhóm</th>
                    <th className="py-2 pr-3 text-right">Đóng cửa</th>
                    <th className="py-2 pr-3 text-right">Thay đổi</th>
                    <th className="py-2 pr-3 text-right">SMA5</th>
                    <th className="py-2 pr-3 text-right">SMA20</th>
                    <th className="py-2 pr-3 text-right">Biến động</th>
                    <th className="py-2 pr-3">Xu hướng</th>
                  </tr>
                </thead>
                <tbody>
                  {trends?.items.map((item) => {
                    const chg = new Decimal(item.changePct);
                    const isSelected = item.symbol === selectedSymbol;
                    return (
                      <tr
                        key={item.symbol}
                        onClick={() => setSelectedSymbol(item.symbol)}
                        className={`cursor-pointer border-b border-border/60 transition-colors hover:bg-accent/60 ${
                          isSelected ? 'bg-accent' : ''
                        }`}
                      >
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-foreground">{item.symbol}</div>
                          <div className="text-xs text-muted-foreground">{item.displayName}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge variant="secondary" className="text-[10px]">
                            {item.market}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs">
                          {formatMoney(item.latestClose, item.currencyCode)}
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right font-mono text-xs font-medium ${
                            chg.gt(0)
                              ? 'text-emerald-500'
                              : chg.lt(0)
                                ? 'text-rose-500'
                                : 'text-muted-foreground'
                          }`}
                        >
                          {formatSignedPct(item.changePct)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs text-muted-foreground">
                          {item.sma5 ? formatMoney(item.sma5, item.currencyCode) : '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs text-muted-foreground">
                          {item.sma20 ? formatMoney(item.sma20, item.currencyCode) : '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs">
                          {new Decimal(item.volatilityPct).toFixed(2, Decimal.ROUND_HALF_UP)}%
                        </td>
                        <td className="py-2.5 pr-3">
                          <DirectionBadge item={item} />
                        </td>
                      </tr>
                    );
                  })}
                  {trends?.items.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-sm text-muted-foreground">
                        Không có mã nào khớp bộ lọc.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* OHLCV Chart / Table toggle */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>
                    Biểu đồ tăng/giảm: {candlesData?.symbol ?? selectedSymbol}
                    {candlesData ? ` — ${candlesData.displayName}` : ''}
                  </CardTitle>
                  <CardDescription>
                    Đường giá đóng cửa kèm đường trung bình động SMA5 & SMA20 ({days} phiên gần nhất)
                    {candlesData ? ` · Nguồn: ${candlesData.source}` : ''}
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {RANGE_OPTIONS.map((r) => (
                    <Button
                      key={r}
                      size="sm"
                      variant={days === r ? 'default' : 'outline'}
                      onClick={() => setDays(r)}
                    >
                      {r} ngày
                    </Button>
                  ))}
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
              </div>
            </CardHeader>
            <CardContent>
              {loadingCandles ? (
                <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang tải chuỗi nến OHLCV...
                </div>
              ) : !candlesData || chartData.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Chưa có dữ liệu nến cho mã {selectedSymbol}.
                </p>
              ) : chartMode === 'chart' ? (
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fontSize: 11 }}
                        width={72}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          borderColor: 'hsl(var(--border))',
                          color: 'hsl(var(--foreground))',
                        }}
                        labelStyle={{
                          color: 'hsl(var(--foreground))',
                          fontWeight: 600,
                        }}
                        formatter={(
                          value: unknown,
                          name: string | number | undefined,
                          item: { payload?: (typeof chartData)[number] },
                        ) => {
                          const label = String(name ?? '');
                          const p = item?.payload;
                          if (!p) return [String(value ?? ''), label];
                          if (label === 'Close') {
                            return [formatMoney(p.close, candlesData.currencyCode), 'Đóng cửa'];
                          }
                          if (label === 'SMA5') {
                            return [
                              p.sma5 ? formatMoney(p.sma5, candlesData.currencyCode) : '—',
                              'SMA5',
                            ];
                          }
                          if (label === 'SMA20') {
                            return [
                              p.sma20 ? formatMoney(p.sma20, candlesData.currencyCode) : '—',
                              'SMA20',
                            ];
                          }
                          return [String(value ?? ''), label];
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="closeChart"
                        name="Close"
                        stroke="#2563eb"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="sma5Chart"
                        name="SMA5"
                        stroke="#16a34a"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        dot={false}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey="sma20Chart"
                        name="SMA20"
                        stroke="#ea580c"
                        strokeWidth={1.5}
                        strokeDasharray="6 3"
                        dot={false}
                        connectNulls
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border text-left text-muted-foreground">
                        <th className="py-2 pr-3">Ngày</th>
                        <th className="py-2 pr-3 text-right">Mở cửa</th>
                        <th className="py-2 pr-3 text-right">Cao nhất</th>
                        <th className="py-2 pr-3 text-right">Thấp nhất</th>
                        <th className="py-2 pr-3 text-right">Đóng cửa</th>
                        <th className="py-2 pr-3 text-right">SMA5</th>
                        <th className="py-2 pr-3 text-right">SMA20</th>
                        <th className="py-2 pr-3 text-right">Khối lượng</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...chartData].reverse().map((row) => (
                        <tr key={row.date} className="border-b border-border/50 font-mono">
                          <td className="py-1.5 pr-3">{row.date}</td>
                          <td className="py-1.5 pr-3 text-right">
                            {formatMoney(row.open, candlesData.currencyCode)}
                          </td>
                          <td className="py-1.5 pr-3 text-right">
                            {formatMoney(row.high, candlesData.currencyCode)}
                          </td>
                          <td className="py-1.5 pr-3 text-right">
                            {formatMoney(row.low, candlesData.currencyCode)}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-semibold">
                            {formatMoney(row.close, candlesData.currencyCode)}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-muted-foreground">
                            {row.sma5 ? formatMoney(row.sma5, candlesData.currencyCode) : '—'}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-muted-foreground">
                            {row.sma20 ? formatMoney(row.sma20, candlesData.currencyCode) : '—'}
                          </td>
                          <td className="py-1.5 pr-3 text-right text-muted-foreground">
                            {new Decimal(row.volume).toFixed(0, Decimal.ROUND_HALF_UP)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <MarketSyncPanel
            onSynced={() => {
              void loadOverview();
              void loadCandles(selectedSymbol, days);
            }}
          />
        </>
      )}
    </div>
  );
}
