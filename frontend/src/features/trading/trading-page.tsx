import {
  formatMoney,
  formatPercent,
  formatRMultiple,
  parseShorthandAmount,
  type MistakeTagDto,
  type PositionSizeCalculateResultDto,
  type TradeDirection,
  type TradeDto,
  type TradeMarket,
  type TradeMode,
  type TradingAnalyticsDto,
  type TradingStrategyDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  BarChart3,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Plus,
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

type TradingTab = 'calculator' | 'journal' | 'analytics' | 'strategies';

function tryParse(raw: string): string | null {
  try {
    return parseShorthandAmount(raw);
  } catch {
    return null;
  }
}

export function TradingPage() {
  const [mode, setMode] = useState<TradeMode>('PAPER');
  const [tab, setTab] = useState<TradingTab>('calculator');
  const [trades, setTrades] = useState<TradeDto[]>([]);
  const [strategies, setStrategies] = useState<TradingStrategyDto[]>([]);
  const [mistakeTags, setMistakeTags] = useState<MistakeTagDto[]>([]);
  const [analytics, setAnalytics] = useState<TradingAnalyticsDto | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [analyticsView, setAnalyticsView] = useState<'chart' | 'table'>('chart');

  // Calculator state
  const [calcCapital, setCalcCapital] = useState('100tr');
  const [calcRiskPct, setCalcRiskPct] = useState('0.5');
  const [calcDirection, setCalcDirection] = useState<TradeDirection>('LONG');
  const [calcEntry, setCalcEntry] = useState('25000');
  const [calcStop, setCalcStop] = useState('23500');
  const [calcTp, setCalcTp] = useState('29500');
  const [calcLot, setCalcLot] = useState('100');
  const [calcResult, setCalcResult] = useState<PositionSizeCalculateResultDto | null>(null);

  // New trade form
  const [symbol, setSymbol] = useState('');
  const [market, setMarket] = useState<TradeMarket>('VN_STOCK');
  const [direction, setDirection] = useState<TradeDirection>('LONG');
  const [ccy, setCcy] = useState('VND');
  const [qtyRaw, setQtyRaw] = useState('');
  const [entryRaw, setEntryRaw] = useState('');
  const [slRaw, setSlRaw] = useState('');
  const [tpRaw, setTpRaw] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Close & Review state
  const [closingTrade, setClosingTrade] = useState<TradeDto | null>(null);
  const [exitRaw, setExitRaw] = useState('');
  const [exitFeesRaw, setExitFeesRaw] = useState('0');
  const [reviewingTrade, setReviewingTrade] = useState<TradeDto | null>(null);
  const [followedPlan, setFollowedPlan] = useState(true);
  const [lesson, setLesson] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  // Strategy form
  const [stratName, setStratName] = useState('');
  const [stratDesc, setStratDesc] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [t, s, m, a] = await Promise.all([
        apiFetch<TradeDto[]>(`/trading/trades?mode=${mode}`),
        apiFetch<TradingStrategyDto[]>('/trading/strategies'),
        apiFetch<MistakeTagDto[]>('/trading/mistake-tags'),
        apiFetch<TradingAnalyticsDto>(`/trading/analytics?mode=${mode}`),
      ]);
      setTrades(t);
      setStrategies(s);
      setMistakeTags(m);
      setAnalytics(a);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tải dữ liệu Trading.',
      });
    }
  }, [mode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCalculate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    const cap = tryParse(calcCapital);
    const entry = tryParse(calcEntry);
    const sl = tryParse(calcStop);
    const tp = calcTp ? tryParse(calcTp) : null;
    if (!cap || !entry || !sl) {
      setFeedback({ type: 'error', text: 'Vốn, Entry, Stop Loss phải hợp lệ.' });
      return;
    }
    try {
      const res = await apiFetch<PositionSizeCalculateResultDto>(
        '/trading/position-size/calculate',
        {
          method: 'POST',
          body: JSON.stringify({
            tradingCapital: cap,
            riskPct: calcRiskPct,
            direction: calcDirection,
            entryPrice: entry,
            stopLoss: sl,
            ...(tp ? { takeProfit: tp } : {}),
            lotSize: calcLot,
          }),
        },
      );
      setCalcResult(res);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tính Position Size.',
      });
    }
  };

  const handleCreateTrade = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    const qty = tryParse(qtyRaw);
    const entry = tryParse(entryRaw);
    const sl = slRaw ? tryParse(slRaw) : null;
    const tp = tpRaw ? tryParse(tpRaw) : null;
    if (!qty || !entry) {
      setFeedback({ type: 'error', text: 'Khối lượng và giá vào không hợp lệ.' });
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch<TradeDto>('/trading/trades', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          symbol: symbol.trim().toUpperCase(),
          market,
          direction,
          currencyCode: ccy,
          quantity: qty,
          entryPrice: entry,
          ...(sl ? { stopLoss: sl } : {}),
          ...(tp ? { takeProfit: tp } : {}),
          ...(reason.trim() ? { entryReason: reason.trim() } : {}),
        }),
      });
      setSymbol('');
      setQtyRaw('');
      setEntryRaw('');
      setSlRaw('');
      setTpRaw('');
      setReason('');
      setFeedback({
        type: 'success',
        text: `Đã mở lệnh ${mode}. Kiểm tra Risk Center nếu có cảnh báo vi phạm giới hạn.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể mở lệnh.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseTrade = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!closingTrade) return;
    const exit = tryParse(exitRaw);
    const fees = tryParse(exitFeesRaw || '0');
    if (!exit || !fees) return;
    try {
      await apiFetch(`/trading/trades/${closingTrade.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ exitPrice: exit, fees }),
      });
      setClosingTrade(null);
      setFeedback({ type: 'success', text: 'Đã đóng lệnh và tự tính P&L / R-multiple.' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể đóng lệnh.',
      });
    }
  };

  const handleSaveReview = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!reviewingTrade) return;
    try {
      await apiFetch(`/trading/trades/${reviewingTrade.id}/review`, {
        method: 'PUT',
        body: JSON.stringify({
          preTradeChecklist: [],
          followedPlan,
          lessonLearned: lesson.trim() || null,
          mistakeTagIds: selectedTags,
        }),
      });
      setReviewingTrade(null);
      setFeedback({ type: 'success', text: 'Đã lưu Post-Trade Review & Mistake Tags.' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể lưu review.',
      });
    }
  };

  const handleCreateStrategy = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await apiFetch('/trading/strategies', {
        method: 'POST',
        body: JSON.stringify({
          name: stratName.trim(),
          description: stratDesc.trim() || null,
          checklistTemplate: ['Đúng xu hướng khung lớn', 'Đã xác định Stop Loss trước khi vào lệnh'],
        }),
      });
      setStratName('');
      setStratDesc('');
      setFeedback({ type: 'success', text: 'Đã thêm chiến lược giao dịch.' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiClientError ? err.message : 'Không thể tạo chiến lược.',
      });
    }
  };

  const equityData = useMemo(
    () =>
      (analytics?.equityCurve ?? []).map((p) => ({
        ...p,
        equityChart: new Decimal(p.equity).toNumber(),
      })),
    [analytics],
  );

  return (
    <div className="space-y-6">
      {/* Mandatory PAPER vs REAL isolation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-2">
          <Badge variant={mode === 'PAPER' ? 'warning' : 'destructive'}>
            {mode === 'PAPER' ? 'PAPER (Mô phỏng — không ảnh hưởng Net Worth)' : 'REAL (Tiền thật)'}
          </Badge>
          <span className="text-xs text-muted-foreground">
            Luôn cô lập tuyệt đối PAPER và REAL, không trộn chung P&amp;L.
          </span>
        </div>
        <div className="flex rounded-md bg-muted p-1">
          <button
            type="button"
            onClick={() => setMode('PAPER')}
            className={`rounded-sm px-3 py-1 text-xs font-medium ${
              mode === 'PAPER' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            PAPER
          </button>
          <button
            type="button"
            onClick={() => setMode('REAL')}
            className={`rounded-sm px-3 py-1 text-xs font-medium ${
              mode === 'REAL' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            REAL
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap rounded-md bg-muted p-1 w-fit">
        {(
          [
            { id: 'calculator', label: 'Position Size', icon: Calculator },
            { id: 'journal', label: `Journal (${trades.length})`, icon: ClipboardCheck },
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
            { id: 'strategies', label: 'Chiến lược', icon: Plus },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium ${
                tab === t.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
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

      {tab === 'calculator' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Position Size Calculator (ROUND_DOWN)</CardTitle>
              <CardDescription>
                Luôn làm tròn XUỐNG khối lượng để không bao giờ vượt giới hạn rủi ro.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCalculate(e)} className="grid gap-3 sm:grid-cols-2">
                <input
                  value={calcCapital}
                  onChange={(e) => setCalcCapital(e.target.value)}
                  placeholder="Vốn trading (VD: 100tr)"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={calcRiskPct}
                  onChange={(e) => setCalcRiskPct(e.target.value)}
                  placeholder="Rủi ro % (VD: 0.5)"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <select
                  value={calcDirection}
                  onChange={(e) => setCalcDirection(e.target.value as TradeDirection)}
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  <option value="LONG">LONG</option>
                  <option value="SHORT">SHORT</option>
                </select>
                <input
                  value={calcLot}
                  onChange={(e) => setCalcLot(e.target.value)}
                  placeholder="Bước lô (100 hoặc 0.001)"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={calcEntry}
                  onChange={(e) => setCalcEntry(e.target.value)}
                  placeholder="Entry Price"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={calcStop}
                  onChange={(e) => setCalcStop(e.target.value)}
                  placeholder="Stop Loss"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={calcTp}
                  onChange={(e) => setCalcTp(e.target.value)}
                  placeholder="Take Profit (tùy chọn)"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm sm:col-span-2"
                />
                <Button type="submit" size="sm" className="sm:col-span-2">
                  <Calculator className="h-4 w-4" />
                  Tính khối lượng an toàn
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Kết quả tính toán</CardTitle>
              <CardDescription>Tham khảo học tập, không phải lời khuyên đầu tư.</CardDescription>
            </CardHeader>
            <CardContent>
              {!calcResult ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nhập thông số bên trái và bấm Tính khối lượng an toàn.
                </p>
              ) : (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Khối lượng tối đa:</span>
                    <strong className="text-lg text-primary">{calcResult.maxQuantity}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Rủi ro dự kiến tối đa:</span>
                    <strong>{calcResult.riskAmount}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Rủi ro thực tế:</span>
                    <strong>
                      {calcResult.actualRisk} ({formatPercent(calcResult.actualRiskPct)})
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Giá trị vị thế:</span>
                    <strong>{calcResult.positionValue}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Tỷ lệ R:R:</span>
                    <strong>{calcResult.riskRewardRatio ? `${calcResult.riskRewardRatio}R` : '—'}</strong>
                  </div>
                  {calcResult.exceedsCapital && (
                    <Badge variant="destructive" className="mt-2">
                      <AlertTriangle className="h-3 w-3" />
                      Vượt vốn (tối đa theo vốn: {calcResult.maxQuantityByCapital})
                    </Badge>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'journal' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Mở lệnh mới ({mode})</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateTrade(e)} className="grid gap-3 sm:grid-cols-4">
                <input
                  required
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  placeholder="Mã (VD: VCB, BTC)"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <select
                  value={market}
                  onChange={(e) => setMarket(e.target.value as TradeMarket)}
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  <option value="VN_STOCK">Chứng khoán VN</option>
                  <option value="CRYPTO">Crypto</option>
                  <option value="FOREX">Forex</option>
                  <option value="COMMODITY">Hàng hóa</option>
                </select>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as TradeDirection)}
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  <option value="LONG">LONG</option>
                  <option value="SHORT">SHORT</option>
                </select>
                <select
                  value={ccy}
                  onChange={(e) => setCcy(e.target.value)}
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  <option value="VND">VND</option>
                  <option value="USD">USD</option>
                </select>
                <input
                  required
                  value={qtyRaw}
                  onChange={(e) => setQtyRaw(e.target.value)}
                  placeholder="Khối lượng"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  required
                  value={entryRaw}
                  onChange={(e) => setEntryRaw(e.target.value)}
                  placeholder="Entry Price"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={slRaw}
                  onChange={(e) => setSlRaw(e.target.value)}
                  placeholder="Stop Loss"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={tpRaw}
                  onChange={(e) => setTpRaw(e.target.value)}
                  placeholder="Take Profit"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Lý do vào lệnh"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm sm:col-span-3"
                />
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Ghi lệnh {mode}
                </Button>
              </form>
            </CardContent>
          </Card>

          {closingTrade && (
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle>Đóng lệnh: {closingTrade.symbol}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleCloseTrade(e)} className="grid gap-3 sm:grid-cols-3">
                  <input
                    required
                    value={exitRaw}
                    onChange={(e) => setExitRaw(e.target.value)}
                    placeholder="Giá thoát (Exit Price)"
                    className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                  />
                  <input
                    value={exitFeesRaw}
                    onChange={(e) => setExitFeesRaw(e.target.value)}
                    placeholder="Tổng phí"
                    className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                  />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm">Đóng lệnh</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setClosingTrade(null)}>Hủy</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {reviewingTrade && (
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle>Post-Trade Review: {reviewingTrade.symbol}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleSaveReview(e)} className="space-y-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={followedPlan}
                      onChange={(e) => setFollowedPlan(e.target.checked)}
                    />
                    Tuân thủ đúng kế hoạch Pre-Trade
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {mistakeTags.map((tag) => {
                      const active = selectedTags.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() =>
                            setSelectedTags((prev) =>
                              active ? prev.filter((x) => x !== tag.id) : [...prev, tag.id],
                            )
                          }
                          className={`rounded-full border px-2.5 py-1 text-xs ${
                            active
                              ? 'border-destructive bg-destructive/15 text-destructive'
                              : 'border-border text-muted-foreground'
                          }`}
                        >
                          {tag.name}
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    rows={3}
                    value={lesson}
                    onChange={(e) => setLesson(e.target.value)}
                    placeholder="Bài học rút ra..."
                    className="w-full rounded-md border border-input bg-background p-2.5 text-sm"
                  />
                  <div className="flex gap-2">
                    <Button type="submit" size="sm">Lưu Review</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setReviewingTrade(null)}>Hủy</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="overflow-x-auto p-0">
              {trades.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Chưa có lệnh {mode} nào.
                </p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="border-b border-border bg-muted/40 text-left text-muted-foreground">
                    <tr>
                      <th className="p-3">Mã</th>
                      <th className="p-3">Hướng / Trạng thái</th>
                      <th className="p-3 text-right">KL × Entry</th>
                      <th className="p-3 text-right">Net P&amp;L</th>
                      <th className="p-3 text-right">R</th>
                      <th className="p-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {trades.map((tr) => (
                      <tr key={tr.id}>
                        <td className="p-3 font-semibold">{tr.symbol}</td>
                        <td className="p-3">
                          <Badge variant={tr.status === 'OPEN' ? 'secondary' : 'default'}>
                            {tr.direction} · {tr.status}
                          </Badge>
                        </td>
                        <td className="p-3 text-right">
                          {tr.quantity} × {formatMoney(tr.entryPrice, tr.currencyCode)}
                        </td>
                        <td className="p-3 text-right font-semibold">
                          {tr.netPnl !== null ? formatMoney(tr.netPnl, tr.currencyCode) : '—'}
                        </td>
                        <td className="p-3 text-right">
                          {tr.rMultiple !== null ? formatRMultiple(tr.rMultiple) : '—'}
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex gap-1">
                            {tr.status === 'OPEN' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setClosingTrade(tr);
                                  setExitRaw(tr.entryPrice);
                                }}
                              >
                                Đóng
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReviewingTrade(tr);
                                setFollowedPlan(tr.review?.followedPlan ?? true);
                                setLesson(tr.review?.lessonLearned ?? '');
                                setSelectedTags(tr.review?.mistakeTags.map((m) => m.id) ?? []);
                              }}
                            >
                              Review
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'analytics' && analytics && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Win Rate ({analytics.totalTrades} lệnh đóng)</CardDescription>
                <CardTitle>{formatPercent(analytics.winRatePct)}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Profit Factor</CardDescription>
                <CardTitle>{analytics.profitFactor ?? 'N/A (chưa có lệnh thua)'}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Expectancy / lệnh</CardDescription>
                <CardTitle>{analytics.expectancy}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Max Drawdown</CardDescription>
                <CardTitle className="text-destructive">
                  {analytics.maxDrawdownAbs} ({formatPercent(analytics.maxDrawdownPct)})
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <CardTitle>Đường cong vốn ({mode})</CardTitle>
              <div className="flex rounded-md bg-muted p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAnalyticsView('chart')}
                  className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 ${
                    analyticsView === 'chart' ? 'bg-background shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" /> Biểu đồ
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsView('table')}
                  className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 ${
                    analyticsView === 'table' ? 'bg-background shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" /> Bảng
                </button>
              </div>
            </CardHeader>
            <CardContent>
              {equityData.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Chưa có lệnh {mode} đã đóng để vẽ đường cong vốn.
                </p>
              ) : analyticsView === 'chart' ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={equityData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="symbol" tick={{ fontSize: 11 }} />
                      <YAxis width={90} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="equityChart" stroke="#10b981" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="border-b border-border bg-muted/40 text-left">
                    <tr>
                      <th className="p-2">#</th>
                      <th className="p-2">Mã</th>
                      <th className="p-2 text-right">Net P&amp;L</th>
                      <th className="p-2 text-right">Equity</th>
                      <th className="p-2 text-right">DD %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {analytics.equityCurve.map((p) => (
                      <tr key={p.tradeId}>
                        <td className="p-2">{p.index}</td>
                        <td className="p-2 font-medium">{p.symbol}</td>
                        <td className="p-2 text-right">{p.netPnl}</td>
                        <td className="p-2 text-right font-semibold">{p.equity}</td>
                        <td className="p-2 text-right">{formatPercent(p.drawdownPct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          {analytics.mistakeTagStats.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Thống kê theo Mistake Tag</CardTitle>
                <CardDescription>
                  Một lệnh có thể gắn nhiều thẻ nên tổng P&amp;L các thẻ không cộng trực tiếp thành tổng P&amp;L tài khoản.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <table className="w-full text-xs">
                  <thead className="border-b border-border bg-muted/40 text-left">
                    <tr>
                      <th className="p-2">Thẻ lỗi</th>
                      <th className="p-2 text-right">Số lệnh</th>
                      <th className="p-2 text-right">Tổng Net P&amp;L</th>
                      <th className="p-2 text-right">TB R-multiple</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {analytics.mistakeTagStats.map((m) => (
                      <tr key={m.tagId}>
                        <td className="p-2 font-medium">{m.name}</td>
                        <td className="p-2 text-right">{m.tradeCount}</td>
                        <td className="p-2 text-right">{m.netPnlSum}</td>
                        <td className="p-2 text-right">{m.avgRMultiple ? `${m.avgRMultiple}R` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {tab === 'strategies' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Thêm chiến lược giao dịch</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateStrategy(e)} className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  value={stratName}
                  onChange={(e) => setStratName(e.target.value)}
                  placeholder="Tên chiến lược (VD: Breakout MA20)"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <input
                  value={stratDesc}
                  onChange={(e) => setStratDesc(e.target.value)}
                  placeholder="Mô tả ngắn"
                  className="flex h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                />
                <Button type="submit" size="sm">Thêm chiến lược</Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {strategies.map((s) => (
              <Card key={s.id}>
                <CardHeader>
                  <CardTitle>{s.name}</CardTitle>
                  <CardDescription>{s.description ?? 'Không có mô tả'}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
