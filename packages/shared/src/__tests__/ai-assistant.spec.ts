import { describe, expect, it } from 'vitest';
import {
  AI_ASSISTANT_DISCLAIMER,
  AiAskRequestSchema,
  AiInsightsQuerySchema,
  UpdateAiConsentRequestSchema,
} from '../schemas/ai-assistant';

describe('ai-assistant schemas', () => {
  it('validates consent payload', () => {
    expect(
      UpdateAiConsentRequestSchema.parse({
        isEnabled: true,
        allowCashFlow: true,
        allowRisk: false,
        allowTrading: true,
      }),
    ).toEqual({
      isEnabled: true,
      allowCashFlow: true,
      allowRisk: false,
      allowTrading: true,
    });
  });

  it('defaults tradingMode to PAPER on insights query and ask request', () => {
    expect(AiInsightsQuerySchema.parse({})).toEqual({ tradingMode: 'PAPER' });
    expect(AiInsightsQuerySchema.parse({ tradingMode: 'REAL', currency: 'USD' })).toEqual({
      tradingMode: 'REAL',
      currency: 'USD',
    });
    expect(AiAskRequestSchema.parse({ question: '  Net Worth?  ' })).toEqual({
      question: 'Net Worth?',
      tradingMode: 'PAPER',
    });
  });

  it('rejects overly short or long questions and includes disclaimer', () => {
    expect(() => AiAskRequestSchema.parse({ question: 'a' })).toThrow();
    expect(() => AiAskRequestSchema.parse({ question: 'a'.repeat(501) })).toThrow();
    expect(AI_ASSISTANT_DISCLAIMER).toContain('không phải lời khuyên đầu tư');
  });
});
