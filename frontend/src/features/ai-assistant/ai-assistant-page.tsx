import {
  AI_ASSISTANT_DISCLAIMER,
  type AiAskResponseDto,
  type AiConsentDto,
  type AiInsightSeverity,
  type AiInsightsResponseDto,
  type TradeMode,
} from '@mywealth/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiFetch } from '@/lib/api-client';

const QUICK_PROMPTS = [
  'Tóm tắt Net Worth và 3 vùng vốn hiện tại',
  'Quỹ khẩn cấp và dòng tiền tháng này thế nào?',
  'Có cảnh báo rủi ro nào đang mở không?',
  'Thống kê Win Rate và lỗi giao dịch của tôi',
] as const;

function SeverityBadge({ severity }: { severity: AiInsightSeverity }) {
  if (severity === 'WARNING') {
    return (
      <Badge variant="warning">
        <AlertTriangle className="h-3 w-3" /> Cần chú ý
      </Badge>
    );
  }
  if (severity === 'POSITIVE') {
    return (
      <Badge variant="default">
        <CheckCircle2 className="h-3 w-3" /> Ổn định
      </Badge>
    );
  }
  return (
    <Badge variant="secondary">
      <Info className="h-3 w-3" /> Thông tin
    </Badge>
  );
}

export function AiAssistantPage() {
  const [consent, setConsent] = useState<AiConsentDto | null>(null);
  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftCashFlow, setDraftCashFlow] = useState(true);
  const [draftRisk, setDraftRisk] = useState(true);
  const [draftTrading, setDraftTrading] = useState(true);

  const [tradingMode, setTradingMode] = useState<TradeMode>('PAPER');
  const [insights, setInsights] = useState<AiInsightsResponseDto | null>(null);
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<AiAskResponseDto[]>([]);

  const [loadingConsent, setLoadingConsent] = useState(true);
  const [savingConsent, setSavingConsent] = useState(false);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [asking, setAsking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadInsights = useCallback(async (mode: TradeMode) => {
    setLoadingInsights(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<AiInsightsResponseDto>(
        `/ai-assistant/insights?tradingMode=${mode}`,
      );
      setInsights(res);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải tóm tắt Trợ lý AI.',
      );
    } finally {
      setLoadingInsights(false);
    }
  }, []);

  const loadConsent = useCallback(async () => {
    setLoadingConsent(true);
    setErrorMsg(null);
    try {
      const c = await apiFetch<AiConsentDto>('/ai-assistant/consent');
      setConsent(c);
      setDraftEnabled(c.isEnabled);
      if (c.consentedAt || c.revokedAt) {
        setDraftCashFlow(c.allowCashFlow);
        setDraftRisk(c.allowRisk);
        setDraftTrading(c.allowTrading);
      }
      if (c.isEnabled) {
        await loadInsights('PAPER');
      } else {
        setInsights(null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể tải cài đặt Quyền riêng tư AI.',
      );
    } finally {
      setLoadingConsent(false);
    }
  }, [loadInsights]);

  useEffect(() => {
    void loadConsent();
  }, [loadConsent]);

  const handleSaveConsent = async (enabled: boolean) => {
    setSavingConsent(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const saved = await apiFetch<AiConsentDto>('/ai-assistant/consent', {
        method: 'PUT',
        body: JSON.stringify({
          isEnabled: enabled,
          allowCashFlow: enabled ? draftCashFlow : false,
          allowRisk: enabled ? draftRisk : false,
          allowTrading: enabled ? draftTrading : false,
        }),
      });
      setConsent(saved);
      setDraftEnabled(saved.isEnabled);
      if (saved.isEnabled) {
        setNotice('Đã lưu quyền truy cập chỉ đọc (đã ghi vào audit_logs).');
        await loadInsights(tradingMode);
      } else {
        setInsights(null);
        setQaHistory([]);
        setNotice('Đã thu hồi quyền truy cập của Trợ lý AI (đã ghi vào audit_logs).');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể cập nhật Quyền riêng tư AI.',
      );
    } finally {
      setSavingConsent(false);
    }
  };

  const handleModeChange = (mode: TradeMode) => {
    setTradingMode(mode);
    if (consent?.isEnabled) {
      void loadInsights(mode);
    }
  };

  const submitQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 2) return;
    setAsking(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<AiAskResponseDto>('/ai-assistant/ask', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed, tradingMode }),
      });
      setQaHistory((prev) => [res, ...prev]);
      setQuestion('');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Không thể gửi câu hỏi tới Trợ lý AI.',
      );
    } finally {
      setAsking(false);
    }
  };

  const handleAskSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  if (loadingConsent) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Đang tải cài đặt Quyền riêng tư Trợ lý AI...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner */}
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
              <Sparkles className="h-4 w-4 shrink-0 text-primary" />
              <span>{AI_ASSISTANT_DISCLAIMER}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary">READ-ONLY</Badge>
              <Badge variant="secondary">LOCAL_RULE_ENGINE</Badge>
              <Badge variant="default">Không gửi dữ liệu ra bên ngoài</Badge>
            </div>
          </div>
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

      {/* Privacy Consent Panel */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Quyền riêng tư & Phạm vi dữ liệu
              </CardTitle>
              <CardDescription>
                Chỉ các nhóm dữ liệu được bạn chọn bên dưới mới được đọc để tạo tóm tắt. Mọi thay đổi đều được lưu vào audit_logs.
              </CardDescription>
            </div>
            <Badge variant={consent?.isEnabled ? 'default' : 'secondary'}>
              {consent?.isEnabled ? 'Đang bật' : 'Đang tắt'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={draftEnabled}
              onChange={(e) => setDraftEnabled(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Bật Trợ lý AI chỉ đọc (xử lý cục bộ, không kết nối LLM bên ngoài)
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border p-3 text-xs">
              <input
                type="checkbox"
                checked={draftCashFlow}
                disabled={!draftEnabled}
                onChange={(e) => setDraftCashFlow(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                <span className="block font-medium text-foreground">Dòng tiền & Net Worth</span>
                <span className="text-muted-foreground">Tài sản ròng, 3 vùng vốn, quỹ khẩn cấp, thu/chi tháng.</span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border p-3 text-xs">
              <input
                type="checkbox"
                checked={draftRisk}
                disabled={!draftEnabled}
                onChange={(e) => setDraftRisk(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                <span className="block font-medium text-foreground">Trung tâm Rủi ro</span>
                <span className="text-muted-foreground">Ngưỡng giới hạn và cảnh báo rủi ro chưa xác nhận.</span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border p-3 text-xs">
              <input
                type="checkbox"
                checked={draftTrading}
                disabled={!draftEnabled}
                onChange={(e) => setDraftTrading(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                <span className="block font-medium text-foreground">Nhật ký Trading</span>
                <span className="text-muted-foreground">Win Rate, Profit Factor, Drawdown, Mistake Tags (tách PAPER/REAL).</span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={savingConsent}
              onClick={() => void handleSaveConsent(draftEnabled)}
            >
              {savingConsent && <Loader2 className="h-4 w-4 animate-spin" />}
              Lưu cài đặt Quyền riêng tư
            </Button>
            {consent?.isEnabled && (
              <Button
                size="sm"
                variant="outline"
                disabled={savingConsent}
                onClick={() => void handleSaveConsent(false)}
              >
                Thu hồi quyền truy cập
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Insights & Ask when enabled */}
      {consent?.isEnabled && (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Tóm tắt thông minh</CardTitle>
                  <CardDescription>
                    Chế độ Trading đang tách riêng:{' '}
                    <strong className="text-foreground">
                      {tradingMode === 'PAPER' ? 'PAPER (Tiền ảo)' : 'REAL (Tiền thật)'}
                    </strong>
                    {insights ? ` · Cập nhật: ${new Date(insights.asOf).toLocaleString('vi-VN')}` : ''}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={tradingMode === 'PAPER' ? 'default' : 'outline'}
                    onClick={() => handleModeChange('PAPER')}
                  >
                    PAPER
                  </Button>
                  <Button
                    size="sm"
                    variant={tradingMode === 'REAL' ? 'default' : 'outline'}
                    onClick={() => handleModeChange('REAL')}
                  >
                    REAL
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={loadingInsights}
                    onClick={() => void loadInsights(tradingMode)}
                  >
                    {loadingInsights ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    Làm mới
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {loadingInsights && !insights ? (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang phân tích dữ liệu cục bộ...
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {insights?.insights.map((card) => (
                    <div
                      key={card.id}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-border p-4"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-foreground">{card.title}</h3>
                          <SeverityBadge severity={card.severity} />
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {card.summary}
                        </p>
                        {card.metrics.length > 0 && (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            {card.metrics.map((m) => (
                              <div
                                key={m.label}
                                className="rounded bg-muted/50 px-2.5 py-1.5 text-xs"
                              >
                                <span className="block text-[11px] text-muted-foreground">
                                  {m.label}
                                </span>
                                <span className="font-mono font-semibold text-foreground">
                                  {m.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      {card.formulaNote && (
                        <p className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                          Công thức / lưu ý: {card.formulaNote}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Hỏi đáp dữ liệu của bạn (chỉ đọc)</CardTitle>
              <CardDescription>
                Lịch sử hỏi đáp chỉ giữ trong bộ nhớ phiên làm việc hiện tại (không lưu trữ trên trình duyệt).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((p) => (
                  <Button
                    key={p}
                    size="sm"
                    variant="outline"
                    disabled={asking}
                    onClick={() => void submitQuestion(p)}
                  >
                    {p}
                  </Button>
                ))}
              </div>

              <form onSubmit={handleAskSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ví dụ: Quỹ khẩn cấp của tôi đủ mấy tháng?"
                  className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <Button type="submit" size="sm" disabled={asking || question.trim().length < 2}>
                  {asking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Hỏi
                </Button>
              </form>

              <div className="space-y-3">
                {qaHistory.map((item, idx) => (
                  <div
                    key={`${item.asOf}-${idx}`}
                    className="space-y-2 rounded-lg border border-border bg-muted/20 p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-foreground">Hỏi: {item.question}</p>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary">{item.tradingMode}</Badge>
                        {item.refused && <Badge variant="warning">Từ chối tư vấn mua/bán</Badge>}
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-foreground">{item.answer}</p>
                    {item.citations.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {item.citations.map((c) => (
                          <span
                            key={c.label}
                            className="rounded border border-border bg-background px-2 py-0.5 font-mono text-[11px]"
                          >
                            {c.label}: {c.value}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
