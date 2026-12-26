import type { RiskAlertDto, RiskProfileDto, RiskRuleDto } from '@mywealth/shared';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

export function RiskPage() {
  const [profile, setProfile] = useState<RiskProfileDto | null>(null);
  const [rules, setRules] = useState<RiskRuleDto[]>([]);
  const [alerts, setAlerts] = useState<RiskAlertDto[]>([]);
  const [maxRisk, setMaxRisk] = useState('0.5');
  const [maxAlloc, setMaxAlloc] = useState('10');
  const [maxDd, setMaxDd] = useState('10');
  const [maxDaily, setMaxDaily] = useState('2');
  const [maxLosses, setMaxLosses] = useState('3');
  const [paperCap, setPaperCap] = useState('100000000');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, r, a] = await Promise.all([
        apiFetch<RiskProfileDto>('/risk/profile'),
        apiFetch<RiskRuleDto[]>('/risk/rules'),
        apiFetch<RiskAlertDto[]>('/risk/alerts'),
      ]);
      setProfile(p);
      setRules(r);
      setAlerts(a);
      setMaxRisk(p.maxRiskPerTradePct);
      setMaxAlloc(p.maxTradingAllocationPct);
      setMaxDd(p.maxPortfolioDrawdownPct);
      setMaxDaily(p.maxDailyLossPct);
      setMaxLosses(String(p.maxConsecutiveLosses));
      setPaperCap(p.defaultPaperCapital);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/risk/profile', {
        method: 'PUT',
        body: JSON.stringify({
          maxTradingAllocationPct: maxAlloc,
          maxRiskPerTradePct: maxRisk,
          maxPortfolioDrawdownPct: maxDd,
          maxDailyLossPct: maxDaily,
          maxConsecutiveLosses: parseInt(maxLosses, 10) || 3,
          defaultPaperCapital: paperCap,
        }),
      });
      setFeedback('Đã lưu hồ sơ rủi ro và ghi audit_logs.');
      await load();
    } catch (err) {
      setFeedback(err instanceof ApiClientError ? err.message : 'Lỗi lưu hồ sơ.');
    }
  };

  const toggleRule = async (rule: RiskRuleDto) => {
    await apiFetch(`/risk/rules/${rule.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isEnabled: !rule.isEnabled }),
    });
    await load();
  };

  const ackAlert = async (id: string) => {
    await apiFetch(`/risk/alerts/${id}/acknowledge`, { method: 'POST' });
    await load();
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Đang tải Risk Center...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Các ngưỡng mặc định (0.5% / lệnh, 10% phân bổ trading) chỉ là <strong>ví dụ học tập</strong>, không phải khuyến nghị đầu tư.
        </span>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-md border border-primary/40 bg-primary/10 p-3 text-xs text-primary">
          <CheckCircle2 className="h-4 w-4" /> {feedback}
        </div>
      )}

      {profile && (
        <Card>
          <CardHeader>
            <CardTitle>Hồ sơ quản trị rủi ro</CardTitle>
            <CardDescription>Cập nhật gần nhất: {new Date(profile.updatedAt).toLocaleString('vi-VN')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSave(e)} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <div className="flex flex-col justify-between gap-1">
                <label className="text-xs font-medium">Rủi ro tối đa / lệnh (%)</label>
                <input value={maxRisk} onChange={(e) => setMaxRisk(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              </div>
              <div className="flex flex-col justify-between gap-1">
                <label className="text-xs font-medium">Tỷ trọng vốn Trading tối đa (%)</label>
                <input value={maxAlloc} onChange={(e) => setMaxAlloc(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              </div>
              <div className="flex flex-col justify-between gap-1">
                <label className="text-xs font-medium">Max Drawdown (%)</label>
                <input value={maxDd} onChange={(e) => setMaxDd(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              </div>
              <div className="flex flex-col justify-between gap-1">
                <label className="text-xs font-medium">Lỗ tối đa ngày (%)</label>
                <input value={maxDaily} onChange={(e) => setMaxDaily(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              </div>
              <div className="flex flex-col justify-between gap-1">
                <label className="text-xs font-medium">Chuỗi thua tối đa</label>
                <input value={maxLosses} onChange={(e) => setMaxLosses(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              </div>
              <div className="flex flex-col justify-between gap-1">
                <label className="text-xs font-medium">Vốn PAPER mặc định</label>
                <input value={paperCap} onChange={(e) => setPaperCap(e.target.value)} className="flex h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm" />
              </div>
              <div className="flex justify-end sm:col-span-2 xl:col-span-3">
                <Button type="submit" size="sm" className="whitespace-nowrap">Lưu hồ sơ rủi ro</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Quy tắc cảnh báo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {rules.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
              <div>
                <p className="font-medium">
                  {r.ruleType} <Badge variant="secondary">{r.scope}</Badge>
                </p>
                <p className="text-xs text-muted-foreground">{r.description}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void toggleRule(r)}>
                {r.isEnabled ? 'Đang bật' : 'Đã tắt'}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cảnh báo rủi ro ({alerts.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {alerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có cảnh báo rủi ro nào.</p>
          ) : (
            alerts.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-xs">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-500" />
                  <div>
                    <Badge variant={a.severity === 'CRITICAL' ? 'destructive' : 'warning'}>{a.severity}</Badge>{' '}
                    <span>{a.message}</span>
                  </div>
                </div>
                {a.acknowledgedAt ? (
                  <Badge variant="secondary">Đã xác nhận</Badge>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => void ackAlert(a.id)}>
                    Xác nhận đã đọc
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
