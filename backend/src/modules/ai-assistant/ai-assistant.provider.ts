import {
  AI_ASSISTANT_DISCLAIMER,
  formatMoney,
  type AiAskResponseDto,
  type AiInsightCardDto,
  type AiInsightCategory,
  type AiInsightsResponseDto,
  type AiMetricItemDto,
  type DashboardSummaryDto,
  type RiskAlertDto,
  type RiskProfileDto,
  type TradeMode,
  type TradingAnalyticsDto,
} from '@mywealth/shared';
import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';

export const AI_ASSISTANT_PROVIDER = Symbol('AI_ASSISTANT_PROVIDER');

export interface AiReadOnlyContext {
  asOf: string;
  tradingMode: TradeMode;
  scopesUsed: AiInsightCategory[];
  dashboard?: DashboardSummaryDto;
  riskProfile?: RiskProfileDto;
  openAlerts?: RiskAlertDto[];
  tradingAnalytics?: TradingAnalyticsDto;
}

export interface AiAssistantProvider {
  readonly providerId: string;
  readonly isExternal: boolean;
  generateInsights(ctx: AiReadOnlyContext): Promise<AiInsightsResponseDto>;
  answerQuestion(question: string, ctx: AiReadOnlyContext): Promise<AiAskResponseDto>;
}

const BUY_SELL_PATTERNS = [
  'mua gì',
  'bán gì',
  'nên mua',
  'nên bán',
  'mã nào ngon',
  'phím hàng',
  'all in',
  'all-in',
  'có nên vào',
  'có nên cắt',
  'kèo nào',
];

const ZERO = new Decimal(0);
const THREE = new Decimal(3);
const SIX = new Decimal(6);
const TEN = new Decimal(10);

function fmtPct(raw: string): string {
  return `${new Decimal(raw).toFixed(2, Decimal.ROUND_HALF_UP)}%`;
}

/**
 * Local deterministic rule engine — processes strictly read-only user data in-process,
 * never sends data to any external LLM, and never issues personalized buy/sell advice.
 */
@Injectable()
export class LocalRuleAiAssistantProvider implements AiAssistantProvider {
  readonly providerId = 'LOCAL_RULE_ENGINE';
  readonly isExternal = false;

  async generateInsights(ctx: AiReadOnlyContext): Promise<AiInsightsResponseDto> {
    const insights: AiInsightCardDto[] = [];

    if (ctx.dashboard) {
      const d = ctx.dashboard;
      const ccy = d.reportingCurrency;
      const tradingShare = new Decimal(d.capitalBuckets.TRADING.sharePct);
      const maxTradingPct = ctx.riskProfile
        ? new Decimal(ctx.riskProfile.maxTradingAllocationPct)
        : TEN;

      insights.push({
        id: 'cf-net-worth',
        category: 'CASH_FLOW',
        severity: tradingShare.gt(maxTradingPct) ? 'WARNING' : 'INFO',
        title: tradingShare.gt(maxTradingPct)
          ? 'Tỷ trọng vùng vốn Trading đang vượt ngưỡng tham khảo'
          : 'Tổng quan Net Worth SSOT & 3 vùng vốn',
        summary: tradingShare.gt(maxTradingPct)
          ? `Vùng vốn Trading hiện chiếm ${fmtPct(d.capitalBuckets.TRADING.sharePct)} tổng tiền mặt, cao hơn ngưỡng ${fmtPct(maxTradingPct.toString())} (${ctx.riskProfile ? 'cấu hình Risk Profile' : 'ví dụ học tập 10%'}).`
          : `Tài sản ròng (Net Worth SSOT) đạt ${formatMoney(d.netWorth, ccy)}, tách bạch rõ 3 vùng vốn bảo toàn tiền khẩn cấp.`,
        metrics: [
          { label: 'Net Worth SSOT', value: formatMoney(d.netWorth, ccy) },
          { label: 'Quỹ khẩn cấp', value: fmtPct(d.capitalBuckets.EMERGENCY_SPENDING.sharePct) },
          { label: 'Đầu tư dài hạn', value: fmtPct(d.capitalBuckets.LONG_TERM_INVESTMENT.sharePct) },
          { label: 'Vốn Trading', value: fmtPct(d.capitalBuckets.TRADING.sharePct) },
        ],
        formulaNote: 'Net Worth = Tiền mặt + Đầu tư WAC + Tài sản thủ công − Nợ phải trả (chống đếm trùng).',
      });

      if (d.emergencyFundMonths !== null) {
        const efm = new Decimal(d.emergencyFundMonths);
        const efSeverity = efm.lt(THREE) ? 'WARNING' : efm.gte(SIX) ? 'POSITIVE' : 'INFO';
        insights.push({
          id: 'cf-emergency-fund',
          category: 'CASH_FLOW',
          severity: efSeverity,
          title:
            efSeverity === 'WARNING'
              ? 'Quỹ khẩn cấp dưới 3 tháng chi tiêu'
              : efSeverity === 'POSITIVE'
                ? 'Quỹ khẩn cấp đạt từ 6 tháng trở lên'
                : 'Quỹ khẩn cấp ở mức 3–6 tháng chi tiêu',
          summary:
            efSeverity === 'WARNING'
              ? `Dự phòng hiện tại là ${efm.toFixed(1, Decimal.ROUND_HALF_UP)} tháng. Mốc tham khảo an toàn thường từ 3–6 tháng chi tiêu thiết yếu trước khi tăng vốn rủi ro.`
              : `Dự phòng hiện tại ước tính đủ cho ${efm.toFixed(1, Decimal.ROUND_HALF_UP)} tháng chi tiêu dựa trên dữ liệu thu/chi đã ghi nhận.`,
          metrics: [
            { label: 'Emergency Fund Months', value: `${efm.toFixed(1, Decimal.ROUND_HALF_UP)} tháng` },
            { label: 'Số dư quỹ khẩn cấp', value: formatMoney(d.capitalBuckets.EMERGENCY_SPENDING.amount, ccy) },
          ],
          formulaNote: 'Emergency Fund Months = Quỹ EMERGENCY_SPENDING / Chi tiêu bình quân tháng.',
        });
      }

      const income = new Decimal(d.monthlyCashFlow.income);
      const expense = new Decimal(d.monthlyCashFlow.expense);
      const netFlow = income.minus(expense);
      insights.push({
        id: 'cf-monthly-flow',
        category: 'CASH_FLOW',
        severity: netFlow.lt(ZERO) ? 'WARNING' : 'POSITIVE',
        title: `Dòng tiền tháng ${d.monthlyCashFlow.month}`,
        summary:
          netFlow.lt(ZERO)
            ? `Chi tiêu đang lớn hơn thu nhập ${formatMoney(netFlow.abs().toString(), ccy)} trong tháng này.`
            : `Dòng tiền ròng dương ${formatMoney(netFlow.toString(), ccy)}${d.monthlyCashFlow.savingsRatePct ? ` (tỷ lệ tiết kiệm ${fmtPct(d.monthlyCashFlow.savingsRatePct)})` : ''}.`,
        metrics: [
          { label: 'Thu nhập', value: formatMoney(d.monthlyCashFlow.income, ccy) },
          { label: 'Chi tiêu (gồm phí)', value: formatMoney(d.monthlyCashFlow.expense, ccy) },
          { label: 'Dòng tiền ròng', value: formatMoney(netFlow.toString(), ccy) },
        ],
        formulaNote: 'Không tính gốc chuyển khoản nội bộ để tránh làm méo dòng tiền thực.',
      });
    }

    if (ctx.riskProfile) {
      const openCount = ctx.openAlerts?.length ?? 0;
      insights.push({
        id: 'risk-overview',
        category: 'RISK',
        severity: openCount > 0 ? 'WARNING' : 'POSITIVE',
        title:
          openCount > 0
            ? `Có ${openCount} cảnh báo rủi ro chưa xác nhận`
            : 'Không có cảnh báo rủi ro mở',
        summary: `Giới hạn học tập đang bật: tối đa ${fmtPct(ctx.riskProfile.maxRiskPerTradePct)} rủi ro/lệnh, ${fmtPct(ctx.riskProfile.maxTradingAllocationPct)} vốn Trading, và cảnh báo sau ${ctx.riskProfile.maxConsecutiveLosses} lệnh thua liên tiếp.`,
        metrics: [
          { label: 'Cảnh báo đang mở', value: `${openCount}` },
          { label: 'Max Risk / Trade', value: fmtPct(ctx.riskProfile.maxRiskPerTradePct) },
          { label: 'Max Consecutive Losses', value: `${ctx.riskProfile.maxConsecutiveLosses}` },
        ],
        formulaNote: 'Các ngưỡng mặc định chỉ là ví dụ học tập, có thể tự điều chỉnh trong Risk Center.',
      });
    }

    if (ctx.tradingAnalytics) {
      const t = ctx.tradingAnalytics;
      const modeLabel = t.mode === 'PAPER' ? 'PAPER (Tiền ảo)' : 'REAL (Tiền thật)';
      const metrics: AiMetricItemDto[] = [
        { label: `Số lệnh đóng (${t.mode})`, value: `${t.totalTrades}` },
        { label: 'Win Rate', value: fmtPct(t.winRatePct) },
        { label: 'Profit Factor', value: t.profitFactor ?? 'N/A' },
        { label: 'Expectancy', value: t.expectancy },
        { label: 'Max Drawdown', value: fmtPct(t.maxDrawdownPct) },
      ];

      if (t.totalTrades === 0) {
        insights.push({
          id: 'trading-empty',
          category: 'TRADING',
          severity: 'INFO',
          title: `Nhật ký giao dịch ${modeLabel} chưa có lệnh đóng`,
          summary: `Chưa có lệnh ${t.mode} ở trạng thái CLOSED để phân tích Win Rate, Expectancy và Mistake Tags.`,
          metrics,
          formulaNote: 'Chế độ PAPER và REAL luôn tách biệt tuyệt đối.',
        });
      } else {
        const worstTag = [...t.mistakeTagStats].sort((a, b) =>
          new Decimal(a.netPnlSum).cmp(new Decimal(b.netPnlSum)),
        )[0];
        const tagNote = worstTag
          ? ` Thẻ lỗi ảnh hưởng P&L mạnh nhất: "${worstTag.name}" (${worstTag.tradeCount} lệnh, P&L ${worstTag.netPnlSum}).`
          : '';
        const planNote = ` Tuân thủ kế hoạch: ${t.followedPlanStats.followedCount} lệnh (${t.followedPlanStats.followedNetPnl}) vs phá luật: ${t.followedPlanStats.brokenCount} lệnh (${t.followedPlanStats.brokenNetPnl}).`;
        insights.push({
          id: 'trading-summary',
          category: 'TRADING',
          severity: new Decimal(t.totalNetPnl).lt(ZERO) ? 'WARNING' : 'POSITIVE',
          title: `Phân tích hiệu suất Trading — ${modeLabel}`,
          summary: `Tổng P&L ròng ${t.totalNetPnl} qua ${t.totalTrades} lệnh đóng (Win Rate ${fmtPct(t.winRatePct)}).${tagNote}${planNote}`,
          metrics,
          formulaNote: 'Net P&L đã trừ phí; số liệu PAPER không bao giờ cộng vào Net Worth thật.',
        });
      }
    }

    if (insights.length === 0) {
      insights.push({
        id: 'general-no-scopes',
        category: 'GENERAL',
        severity: 'INFO',
        title: 'Chưa cấp quyền cho nhóm dữ liệu nào',
        summary: 'Hãy bật ít nhất một phạm vi dữ liệu (Dòng tiền, Rủi ro hoặc Trading) trong mục Quyền riêng tư để xem phân tích.',
        metrics: [],
        formulaNote: null,
      });
    }

    return {
      providerId: this.providerId,
      isExternal: this.isExternal,
      tradingMode: ctx.tradingMode,
      scopesUsed: ctx.scopesUsed,
      asOf: ctx.asOf,
      insights,
      disclaimer: AI_ASSISTANT_DISCLAIMER,
    };
  }

  async answerQuestion(question: string, ctx: AiReadOnlyContext): Promise<AiAskResponseDto> {
    const q = question.toLowerCase();

    if (BUY_SELL_PATTERNS.some((p) => q.includes(p))) {
      return {
        providerId: this.providerId,
        isExternal: this.isExternal,
        tradingMode: ctx.tradingMode,
        scopesUsed: [],
        question,
        answer:
          'Mình không thể đưa ra khuyến nghị mua/bán, chọn mã hay tư vấn đầu tư cá nhân hóa. Mình chỉ có thể giúp bạn đọc lại dữ liệu thực tế của chính bạn như Net Worth, 3 vùng vốn, quỹ khẩn cấp, cảnh báo rủi ro hoặc thống kê nhật ký giao dịch (Win Rate, Profit Factor, Mistake Tags).',
        refused: true,
        citations: [],
        asOf: ctx.asOf,
        disclaimer: AI_ASSISTANT_DISCLAIMER,
      };
    }

    const asksTrading =
      q.includes('trading') ||
      q.includes('lệnh') ||
      q.includes('win rate') ||
      q.includes('profit factor') ||
      q.includes('mistake') ||
      q.includes('lỗi') ||
      q.includes('pnl') ||
      q.includes('drawdown');

    const asksRisk =
      q.includes('rủi ro') ||
      q.includes('risk') ||
      q.includes('cảnh báo') ||
      q.includes('alert') ||
      q.includes('giới hạn');

    const asksCashFlow =
      q.includes('net worth') ||
      q.includes('tài sản') ||
      q.includes('vùng vốn') ||
      q.includes('khẩn cấp') ||
      q.includes('dòng tiền') ||
      q.includes('chi tiêu') ||
      q.includes('thu nhập') ||
      q.includes('tiết kiệm');

    if (asksTrading && !ctx.tradingAnalytics) {
      return {
        providerId: this.providerId,
        isExternal: this.isExternal,
        tradingMode: ctx.tradingMode,
        scopesUsed: [],
        question,
        answer: 'Phạm vi "Nhật ký Trading" hiện đang tắt trong Cài đặt Quyền riêng tư. Hãy bật quyền này nếu bạn muốn mình tóm tắt dữ liệu lệnh.',
        refused: false,
        citations: [],
        asOf: ctx.asOf,
        disclaimer: AI_ASSISTANT_DISCLAIMER,
      };
    }

    if (asksRisk && !ctx.riskProfile) {
      return {
        providerId: this.providerId,
        isExternal: this.isExternal,
        tradingMode: ctx.tradingMode,
        scopesUsed: [],
        question,
        answer: 'Phạm vi "Trung tâm Rủi ro" hiện đang tắt trong Cài đặt Quyền riêng tư. Hãy bật quyền này để mình kiểm tra cảnh báo và giới hạn rủi ro.',
        refused: false,
        citations: [],
        asOf: ctx.asOf,
        disclaimer: AI_ASSISTANT_DISCLAIMER,
      };
    }

    if (asksCashFlow && !ctx.dashboard) {
      return {
        providerId: this.providerId,
        isExternal: this.isExternal,
        tradingMode: ctx.tradingMode,
        scopesUsed: [],
        question,
        answer: 'Phạm vi "Dòng tiền & Net Worth" hiện đang tắt trong Cài đặt Quyền riêng tư. Hãy bật quyền này để mình tổng hợp tài sản ròng và dòng tiền.',
        refused: false,
        citations: [],
        asOf: ctx.asOf,
        disclaimer: AI_ASSISTANT_DISCLAIMER,
      };
    }

    const parts: string[] = [];
    const citations: AiMetricItemDto[] = [];
    const scopesUsed: AiInsightCategory[] = [];

    if ((asksCashFlow || (!asksRisk && !asksTrading)) && ctx.dashboard) {
      const d = ctx.dashboard;
      const ccy = d.reportingCurrency;
      scopesUsed.push('CASH_FLOW');
      const efmText = d.emergencyFundMonths
        ? `${new Decimal(d.emergencyFundMonths).toFixed(1, Decimal.ROUND_HALF_UP)} tháng`
        : 'chưa đủ dữ liệu chi tiêu';
      parts.push(
        `Net Worth SSOT hiện là ${formatMoney(d.netWorth, ccy)} (Thu ${formatMoney(d.monthlyCashFlow.income, ccy)}, Chi ${formatMoney(d.monthlyCashFlow.expense, ccy)} trong tháng ${d.monthlyCashFlow.month}). Quỹ khẩn cấp: ${efmText}; tỷ trọng Trading: ${fmtPct(d.capitalBuckets.TRADING.sharePct)}.`,
      );
      citations.push(
        { label: 'Net Worth SSOT', value: formatMoney(d.netWorth, ccy) },
        { label: 'Emergency Fund Months', value: efmText },
        { label: 'Trading Bucket Share', value: fmtPct(d.capitalBuckets.TRADING.sharePct) },
      );
    }

    if ((asksRisk || (!asksCashFlow && !asksTrading)) && ctx.riskProfile) {
      const openCount = ctx.openAlerts?.length ?? 0;
      scopesUsed.push('RISK');
      parts.push(
        `Trung tâm rủi ro có ${openCount} cảnh báo chưa xác nhận. Ngưỡng cấu hình hiện tại: tối đa ${fmtPct(ctx.riskProfile.maxRiskPerTradePct)} rủi ro/lệnh, ${fmtPct(ctx.riskProfile.maxTradingAllocationPct)} vốn Trading, và ${ctx.riskProfile.maxConsecutiveLosses} lệnh thua liên tiếp.`,
      );
      citations.push(
        { label: 'Open Risk Alerts', value: `${openCount}` },
        { label: 'Max Risk / Trade', value: fmtPct(ctx.riskProfile.maxRiskPerTradePct) },
      );
    }

    if ((asksTrading || (!asksCashFlow && !asksRisk)) && ctx.tradingAnalytics) {
      const t = ctx.tradingAnalytics;
      scopesUsed.push('TRADING');
      const modeLabel = t.mode === 'PAPER' ? 'PAPER (Tiền ảo)' : 'REAL (Tiền thật)';
      const worstTag = [...t.mistakeTagStats].sort((a, b) =>
        new Decimal(a.netPnlSum).cmp(new Decimal(b.netPnlSum)),
      )[0];
      parts.push(
        `Chế độ ${modeLabel}: ${t.totalTrades} lệnh đã đóng, Win Rate ${fmtPct(t.winRatePct)}, Net P&L ${t.totalNetPnl}, Profit Factor ${t.profitFactor ?? 'N/A'}, Max Drawdown ${fmtPct(t.maxDrawdownPct)}.${worstTag ? ` Lỗi gây lỗ/ảnh hưởng lớn nhất: "${worstTag.name}" (${worstTag.netPnlSum}).` : ''}`,
      );
      citations.push(
        { label: `Closed Trades (${t.mode})`, value: `${t.totalTrades}` },
        { label: 'Win Rate', value: fmtPct(t.winRatePct) },
        { label: 'Total Net P&L', value: t.totalNetPnl },
      );
    }

    return {
      providerId: this.providerId,
      isExternal: this.isExternal,
      tradingMode: ctx.tradingMode,
      scopesUsed,
      question,
      answer:
        parts.length > 0
          ? parts.join(' ')
          : 'Hiện chưa có phạm vi dữ liệu nào được cấp quyền để trả lời câu hỏi này.',
      refused: false,
      citations,
      asOf: ctx.asOf,
      disclaimer: AI_ASSISTANT_DISCLAIMER,
    };
  }
}
