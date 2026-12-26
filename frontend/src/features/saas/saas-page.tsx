import {
  formatMoney,
  type BillingCycle,
  type PlanTier,
  type SaasStatusResponseDto,
  type UserSubscriptionDto,
} from '@mywealth/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Info,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

export function SaasPage() {
  const [status, setStatus] = useState<SaasStatusResponseDto | null>(null);
  const [cycle, setCycle] = useState<BillingCycle>('MONTHLY');
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState<PlanTier | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<SaasStatusResponseDto>('/saas/status');
      setStatus(res);
      setCycle(res.subscription.billingCycle);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải trạng thái gói SaaS.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSwitchPlan = async (planTier: PlanTier) => {
    setSwitching(planTier);
    setNotice(null);
    setErrorMsg(null);
    try {
      await apiFetch<UserSubscriptionDto>('/saas/plan', {
        method: 'PUT',
        body: JSON.stringify({ planTier, billingCycle: cycle }),
      });
      setNotice(`Đã chuyển sang gói ${planTier} (${cycle}) ở chế độ SANDBOX (đã ghi audit_logs).`);
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể đổi gói.');
    } finally {
      setSwitching(null);
    }
  };

  if (loading && !status) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Đang tải gói SaaS & checklist pháp lý VN...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardContent className="flex flex-wrap items-center gap-2 pt-5 text-sm">
          <Info className="h-4 w-4 shrink-0 text-amber-500" />
          <Badge variant="warning">SANDBOX / DEMO</Badge>
          <span>{status?.disclaimer}</span>
        </CardContent>
      </Card>

      {notice && (
        <div className="rounded-md border border-border bg-muted/40 px-4 py-2 text-xs text-foreground">
          {notice}
        </div>
      )}
      {errorMsg && (
        <Card className="border-destructive/50">
          <CardContent className="flex items-center gap-2 pt-5 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </CardContent>
        </Card>
      )}

      {status && (
        <>
          {/* Current Usage */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Crown className="h-5 w-5 text-primary" />
                    Gói hiện tại: {status.subscription.planTier}
                  </CardTitle>
                  <CardDescription>
                    Chu kỳ: {status.subscription.billingCycle} · Trạng thái: {status.subscription.status}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={cycle === 'MONTHLY' ? 'default' : 'outline'}
                    onClick={() => setCycle('MONTHLY')}
                  >
                    Theo tháng
                  </Button>
                  <Button
                    size="sm"
                    variant={cycle === 'YEARLY' ? 'default' : 'outline'}
                    onClick={() => setCycle('YEARLY')}
                  >
                    Theo năm
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">Tài khoản tài chính</p>
                <p className="mt-1 font-mono text-lg font-bold">
                  {status.usage.accountsUsed} / {status.subscription.maxAccounts}
                </p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">Danh mục đầu tư WAC</p>
                <p className="mt-1 font-mono text-lg font-bold">
                  {status.usage.portfoliosUsed} / {status.subscription.maxPortfolios}
                </p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">Lượt Backtesting hôm nay</p>
                <p className="mt-1 font-mono text-lg font-bold">
                  {status.usage.backtestsToday} / {status.subscription.maxBacktestsPerDay}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Plan catalog */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {status.catalog.map((plan) => {
              const isCurrent = status.subscription.planTier === plan.tier;
              const displayPrice =
                cycle === 'MONTHLY' ? plan.monthlyPriceVnd : plan.yearlyPriceVnd;
              return (
                <Card
                  key={plan.tier}
                  className={isCurrent ? 'border-primary' : undefined}
                >
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">{plan.name}</CardTitle>
                      {isCurrent && <Badge variant="default">Đang dùng</Badge>}
                    </div>
                    <CardDescription>{plan.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="font-mono text-2xl font-bold">
                      {formatMoney(displayPrice, 'VND')}
                      <span className="text-xs font-normal text-muted-foreground">
                        /{cycle === 'MONTHLY' ? 'tháng' : 'năm'}
                      </span>
                    </p>
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      <li>• Tối đa {plan.maxAccounts} tài khoản tài chính</li>
                      <li>• Tối đa {plan.maxPortfolios} danh mục đầu tư WAC</li>
                      <li>• Tối đa {plan.maxBacktestsPerDay} lượt backtesting / ngày</li>
                      <li>• Trợ lý AI chỉ đọc (LOCAL_RULE_ENGINE)</li>
                    </ul>
                    <Button
                      size="sm"
                      className="w-full"
                      variant={isCurrent ? 'outline' : 'default'}
                      disabled={switching !== null || (isCurrent && status.subscription.billingCycle === cycle)}
                      onClick={() => void handleSwitchPlan(plan.tier)}
                    >
                      {switching === plan.tier && <Loader2 className="h-4 w-4 animate-spin" />}
                      {isCurrent && status.subscription.billingCycle === cycle
                        ? 'Đang sử dụng'
                        : 'Chuyển gói (SANDBOX)'}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Vietnam Legal Checklist */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-primary" />
                Checklist Pháp lý & Tuân thủ Việt Nam
              </CardTitle>
              <CardDescription>
                Chi tiết đầy đủ tại <code>docs/04-VN-LEGAL-COMPLIANCE-CHECKLIST.md</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {status.legalChecklist.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-foreground">{item.category}</p>
                    <p className="text-muted-foreground">{item.title}</p>
                  </div>
                  <Badge
                    variant={item.status === 'IMPLEMENTED' ? 'default' : 'warning'}
                  >
                    {item.status === 'IMPLEMENTED' ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Đã triển khai
                      </>
                    ) : (
                      'Cần trước khi mở công khai'
                    )}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
