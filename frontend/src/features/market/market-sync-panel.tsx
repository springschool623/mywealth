import {
  formatMoney,
  type MarketSyncConfigDto,
  type MarketSyncRunDto,
  type MarketSyncStatusResponseDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  Clock,
  Loader2,
  Play,
  Save,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const INTERVAL_OPTIONS = [
  { value: 15, label: '15 phút' },
  { value: 30, label: '30 phút' },
  { value: 60, label: '1 giờ' },
  { value: 240, label: '4 giờ' },
  { value: 1440, label: '24 giờ' },
] as const;

interface MarketSyncPanelProps {
  onSynced?: () => void;
}

export function MarketSyncPanel({ onSynced }: MarketSyncPanelProps) {
  const [status, setStatus] = useState<MarketSyncStatusResponseDto | null>(null);
  const [isEnabled, setIsEnabled] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [syncMarketPrices, setSyncMarketPrices] = useState(true);
  const [syncFxRates, setSyncFxRates] = useState(true);
  const [thresholdPct, setThresholdPct] = useState('3.0');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<MarketSyncStatusResponseDto>('/market-sync/status');
      setStatus(res);
      setIsEnabled(res.config.isEnabled);
      setIntervalMinutes(res.config.intervalMinutes);
      setSyncMarketPrices(res.config.syncMarketPrices);
      setSyncFxRates(res.config.syncFxRates);
      setThresholdPct(new Decimal(res.config.volatilityAlertThresholdPct).toString());
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải cấu hình đồng bộ định kỳ.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      await apiFetch<MarketSyncConfigDto>('/market-sync/config', {
        method: 'PUT',
        body: JSON.stringify({
          isEnabled,
          intervalMinutes,
          syncMarketPrices,
          syncFxRates,
          volatilityAlertThresholdPct: thresholdPct.trim() || '3.0',
        }),
      });
      setNotice('Đã lưu lịch đồng bộ định kỳ (đã ghi vào audit_logs).');
      await loadStatus();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể lưu cấu hình đồng bộ định kỳ.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRunNow = async () => {
    setRunning(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const run = await apiFetch<MarketSyncRunDto>('/market-sync/run', {
        method: 'POST',
        body: JSON.stringify({ syncMarketPrices, syncFxRates }),
      });
      setNotice(
        `Đã chạy đồng bộ (${run.status}): ${run.marketSymbolsSynced} mã giá, ${run.fxRatesSynced} cặp tỷ giá FX, ${run.volatilityAlerts.length} cảnh báo biến động.`,
      );
      await loadStatus();
      onSynced?.();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Chạy đồng bộ Giá + FX thất bại.',
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Đồng bộ định kỳ (Cron) & Cảnh báo biến động
            </CardTitle>
            <CardDescription>
              Tự động cập nhật nến thị trường & tỷ giá FX hệ thống (không ghi đè tỷ giá MANUAL của bạn).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={status?.cronEnabledOnServer ? 'default' : 'secondary'}>
              {status?.cronEnabledOnServer ? 'Scheduler sẵn sàng' : 'Scheduler tắt trên server'}
            </Badge>
            <Badge variant={status?.config.isEnabled ? 'default' : 'secondary'}>
              {status?.config.isEnabled ? 'Lịch: BẬT' : 'Lịch: TẮT'}
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {notice && (
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-foreground">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="flex items-center gap-2 rounded-md border border-destructive/50 px-3 py-2 text-xs text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loading && !status ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang tải lịch đồng bộ...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-3 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={(e) => setIsEnabled(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Bật đồng bộ định kỳ (Cron)
              </label>

              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">Chu kỳ chạy</label>
                <select
                  value={intervalMinutes}
                  onChange={(e) => {
                    const matched = INTERVAL_OPTIONS.find(
                      (o) => String(o.value) === e.target.value,
                    );
                    if (matched) setIntervalMinutes(matched.value);
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                >
                  {INTERVAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Mỗi {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">
                  Ngưỡng cảnh báo biến động (%)
                </label>
                <input
                  type="text"
                  value={thresholdPct}
                  onChange={(e) => setThresholdPct(e.target.value)}
                  placeholder="3.0"
                  className="h-9 w-full rounded-md border border-input bg-background px-3 font-mono text-xs text-foreground"
                />
              </div>

              <div className="flex flex-col justify-center gap-1.5 rounded-md border border-border p-3 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={syncMarketPrices}
                    onChange={(e) => setSyncMarketPrices(e.target.checked)}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  Giá thị trường
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={syncFxRates}
                    onChange={(e) => setSyncFxRates(e.target.checked)}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  Tỷ giá FX hệ thống
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={saving} onClick={() => void handleSave()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Lưu lịch đồng bộ
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={running}
                onClick={() => void handleRunNow()}
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Chạy đồng bộ Giá + FX ngay
              </Button>
              {status?.config.lastRunAt && (
                <span className="text-xs text-muted-foreground">
                  Lần chạy gần nhất: {new Date(status.config.lastRunAt).toLocaleString('vi-VN')}
                </span>
              )}
            </div>

            {/* Latest volatility alerts */}
            {status && status.latestVolatilityAlerts.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  Cảnh báo biến động mới nhất (chỉ mang tính thống kê tham khảo)
                </p>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {status.latestVolatilityAlerts.map((alert) => (
                    <div
                      key={`${alert.symbol}-${alert.changePct}`}
                      className="flex items-start justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-foreground">
                          {alert.symbol} — {alert.displayName}
                        </p>
                        <p className="text-muted-foreground">{alert.message}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          Giá gần nhất: {formatMoney(alert.latestClose, alert.currencyCode)} · Nguồn: {alert.source}
                        </p>
                      </div>
                      <Badge variant="warning">
                        {alert.direction === 'UP' ? '+' : ''}
                        {new Decimal(alert.changePct).toFixed(2, Decimal.ROUND_HALF_UP)}%
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Run history */}
            <div className="w-full overflow-x-auto">
              <p className="mb-2 text-xs font-semibold text-foreground">Lịch sử chạy đồng bộ</p>
              <table className="w-full min-w-[680px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 pr-3">Thời điểm</th>
                    <th className="py-2 pr-3">Loại</th>
                    <th className="py-2 pr-3">Trạng thái</th>
                    <th className="py-2 pr-3 text-right">Mã giá</th>
                    <th className="py-2 pr-3 text-right">Tỷ giá FX</th>
                    <th className="py-2 pr-3 text-right">Cảnh báo</th>
                    <th className="py-2 pr-3">Nguồn</th>
                  </tr>
                </thead>
                <tbody>
                  {status?.runs.map((r) => (
                    <tr key={r.id} className="border-b border-border/50">
                      <td className="py-1.5 pr-3">
                        {new Date(r.startedAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-1.5 pr-3">
                        <Badge variant="secondary" className="text-[10px]">
                          {r.triggerType}
                        </Badge>
                      </td>
                      <td className="py-1.5 pr-3">
                        <Badge
                          variant={
                            r.status === 'SUCCESS'
                              ? 'default'
                              : r.status === 'PARTIAL'
                                ? 'warning'
                                : 'destructive'
                          }
                          className="text-[10px]"
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="py-1.5 pr-3 text-right font-mono">{r.marketSymbolsSynced}</td>
                      <td className="py-1.5 pr-3 text-right font-mono">{r.fxRatesSynced}</td>
                      <td className="py-1.5 pr-3 text-right font-mono">
                        {r.volatilityAlerts.length}
                      </td>
                      <td className="py-1.5 pr-3 text-muted-foreground">
                        {[r.marketSource, r.fxSource].filter(Boolean).join(' · ') || '—'}
                      </td>
                    </tr>
                  ))}
                  {(!status || status.runs.length === 0) && (
                    <tr>
                      <td colSpan={7} className="py-4 text-center text-muted-foreground">
                        Chưa có lượt đồng bộ định kỳ nào.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
