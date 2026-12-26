import { describe, expect, it } from 'vitest';
import {
  CreateCategoryRequestSchema,
  CreateFinancialAccountRequestSchema,
  ReconcileFinancialAccountRequestSchema,
  UpdateFinancialAccountRequestSchema,
} from '../index';

describe('Finance Schemas (Slice 1.3)', () => {
  it('accepts valid financial account payload with decimal string opening balance', () => {
    const parsed = CreateFinancialAccountRequestSchema.parse({
      name: '  Vietcombank Quỹ khẩn cấp  ',
      accountType: 'BANK',
      capitalBucket: 'EMERGENCY_SPENDING',
      currencyCode: 'VND',
      openingBalance: '10000000',
      openingBalanceDate: '2026-12-01',
      institutionName: 'Vietcombank',
    });
    expect(parsed.name).toBe('Vietcombank Quỹ khẩn cấp');
    expect(parsed.openingBalance).toBe('10000000');
  });

  it('rejects JSON number for openingBalance and actualBalance', () => {
    expect(() =>
      CreateFinancialAccountRequestSchema.parse({
        name: 'Cash',
        accountType: 'CASH',
        capitalBucket: 'EMERGENCY_SPENDING',
        currencyCode: 'VND',
        openingBalance: 10000000,
        openingBalanceDate: '2026-12-01',
      }),
    ).toThrow();

    expect(() =>
      ReconcileFinancialAccountRequestSchema.parse({
        actualBalance: 15000000,
      }),
    ).toThrow();
  });

  it('rejects empty account update payload', () => {
    expect(() => UpdateFinancialAccountRequestSchema.parse({})).toThrow();
    expect(UpdateFinancialAccountRequestSchema.parse({ isActive: false })).toEqual({
      isActive: false,
    });
  });

  it('validates category creation payload and parentId UUID format', () => {
    expect(
      CreateCategoryRequestSchema.parse({
        name: 'Ăn trưa',
        kind: 'EXPENSE',
        parentId: '11111111-1111-4111-8111-111111111111',
      }),
    ).toEqual({
      name: 'Ăn trưa',
      kind: 'EXPENSE',
      parentId: '11111111-1111-4111-8111-111111111111',
    });

    expect(() =>
      CreateCategoryRequestSchema.parse({
        name: 'Bad Parent',
        kind: 'EXPENSE',
        parentId: 'not-a-uuid',
      }),
    ).toThrow();
  });
});
