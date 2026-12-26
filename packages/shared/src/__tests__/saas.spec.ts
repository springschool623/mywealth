import { describe, expect, it } from 'vitest';
import { SAAS_SANDBOX_DISCLAIMER, SwitchSaasPlanRequestSchema } from '../schemas/saas';

describe('saas schemas', () => {
  it('validates plan tier and defaults billing cycle to MONTHLY', () => {
    expect(SwitchSaasPlanRequestSchema.parse({ planTier: 'PRO' })).toEqual({
      planTier: 'PRO',
      billingCycle: 'MONTHLY',
    });
    expect(SwitchSaasPlanRequestSchema.parse({ planTier: 'TEAM', billingCycle: 'YEARLY' })).toEqual({
      planTier: 'TEAM',
      billingCycle: 'YEARLY',
    });
    expect(() => SwitchSaasPlanRequestSchema.parse({ planTier: 'ENTERPRISE' })).toThrow();
    expect(SAAS_SANDBOX_DISCLAIMER).toContain('SANDBOX');
  });
});
