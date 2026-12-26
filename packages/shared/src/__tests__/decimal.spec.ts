import { describe, expect, it } from 'vitest';
import {
  AssetTypeSchema,
  CurrencyCodeSchema,
  DecimalStringSchema,
  NonNegativeDecimalStringSchema,
  PositiveDecimalStringSchema,
  formatMoney,
  formatPercent,
  formatRMultiple,
  parseShorthandAmount,
} from '../index';

describe('DecimalStringSchema', () => {
  it('accepts valid decimal strings', () => {
    expect(DecimalStringSchema.parse('0')).toBe('0');
    expect(DecimalStringSchema.parse('1500000')).toBe('1500000');
    expect(DecimalStringSchema.parse('12.34567890')).toBe('12.34567890');
    expect(DecimalStringSchema.parse('-500.25')).toBe('-500.25');
    expect(DecimalStringSchema.parse(' 42.5 ')).toBe('42.5');
  });

  it('rejects JSON numbers, scientific notation, NaN, Infinity, and empty strings', () => {
    expect(() => DecimalStringSchema.parse(1500)).toThrow();
    expect(() => DecimalStringSchema.parse('1e6')).toThrow();
    expect(() => DecimalStringSchema.parse('1.5E-4')).toThrow();
    expect(() => DecimalStringSchema.parse('NaN')).toThrow();
    expect(() => DecimalStringSchema.parse('Infinity')).toThrow();
    expect(() => DecimalStringSchema.parse('')).toThrow();
    expect(() => DecimalStringSchema.parse('12,50')).toThrow();
  });

  it('enforces non-negative and positive constraints', () => {
    expect(NonNegativeDecimalStringSchema.parse('0')).toBe('0');
    expect(() => NonNegativeDecimalStringSchema.parse('-0.01')).toThrow();
    expect(() => PositiveDecimalStringSchema.parse('0')).toThrow();
    expect(PositiveDecimalStringSchema.parse('0.00000001')).toBe('0.00000001');
  });
});

describe('CurrencyCodeSchema & AssetTypeSchema', () => {
  it('accepts ISO 4217 uppercase 3-letter currency codes', () => {
    expect(CurrencyCodeSchema.parse('VND')).toBe('VND');
    expect(CurrencyCodeSchema.parse('USD')).toBe('USD');
    expect(() => CurrencyCodeSchema.parse('vnd')).toThrow();
    expect(() => CurrencyCodeSchema.parse('US')).toThrow();
  });

  it('forbids CASH and BANK in manual AssetTypeSchema (SSOT invariant)', () => {
    expect(AssetTypeSchema.parse('GOLD_COMMODITY')).toBe('GOLD_COMMODITY');
    expect(() => AssetTypeSchema.parse('CASH')).toThrow();
    expect(() => AssetTypeSchema.parse('BANK')).toThrow();
  });
});

describe('parseShorthandAmount', () => {
  it('parses Vietnamese shorthand amounts accurately with decimal.js', () => {
    expect(parseShorthandAmount('50k')).toBe('50000');
    expect(parseShorthandAmount('50K')).toBe('50000');
    expect(parseShorthandAmount('2.5tr')).toBe('2500000');
    expect(parseShorthandAmount('2.5m')).toBe('2500000');
    expect(parseShorthandAmount('1ty')).toBe('1000000000');
    expect(parseShorthandAmount('1.25b')).toBe('1250000000');
    expect(parseShorthandAmount('150 000')).toBe('150000');
    expect(parseShorthandAmount('-0k')).toBe('0');
  });

  it('throws on invalid inputs', () => {
    expect(() => parseShorthandAmount('')).toThrow();
    expect(() => parseShorthandAmount('abc')).toThrow();
    expect(() => parseShorthandAmount('50x')).toThrow();
  });
});

describe('formatMoney, formatPercent, formatRMultiple', () => {
  it('formats VND with 0 decimals and dot separators', () => {
    expect(formatMoney('15000000', 'VND')).toBe('15.000.000 ₫');
    expect(formatMoney('-500000.4', 'VND')).toBe('-500.000 ₫');
    expect(formatMoney('1000.5', 'VND')).toBe('1.001 ₫');
    expect(formatMoney('-0', 'VND')).toBe('0 ₫');
  });

  it('formats USD and other currencies with 2 decimals', () => {
    expect(formatMoney('1250.5', 'USD')).toBe('$1,250.50');
    expect(formatMoney('-1250.5', 'USD')).toBe('-$1,250.50');
    expect(formatMoney('1234.567', 'EUR')).toBe('1,234.57 EUR');
  });

  it('preserves precision beyond JS Number.MAX_SAFE_INTEGER', () => {
    expect(formatMoney('90071992547409931234', 'VND')).toBe('90.071.992.547.409.931.234 ₫');
  });

  it('formats percent and R-multiple with 2 decimals', () => {
    expect(formatPercent('0.5')).toBe('0.50%');
    expect(formatPercent('12.345')).toBe('12.35%');
    expect(formatRMultiple('2.154')).toBe('2.15R');
    expect(formatRMultiple('-1')).toBe('-1.00R');
  });
});
