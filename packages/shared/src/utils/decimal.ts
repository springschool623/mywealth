import Decimal from 'decimal.js';

export function toDecimal(value: string | Decimal): Decimal {
  if (value instanceof Decimal) {
    if (!value.isFinite()) {
      throw new Error('Giá trị Decimal không hợp lệ (không hữu hạn)');
    }
    return value;
  }
  const normalized = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    throw new Error(`Chuỗi số thập phân không hợp lệ: "${value}"`);
  }
  const d = new Decimal(normalized);
  if (!d.isFinite()) {
    throw new Error(`Giá trị số không hữu hạn: "${value}"`);
  }
  return d;
}

function addThousandsSeparator(integerPart: string, separator: string): string {
  return integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

export function formatMoney(amountStr: string, currencyCode: string): string {
  const code = currencyCode.trim().toUpperCase();
  const value = toDecimal(amountStr);
  const isNegative = value.isNegative() && !value.isZero();
  const absValue = value.abs();

  if (code === 'VND') {
    const fixed = absValue.toFixed(0, Decimal.ROUND_HALF_UP);
    const formatted = addThousandsSeparator(fixed, '.');
    return `${isNegative ? '-' : ''}${formatted} ₫`;
  }

  const fixed = absValue.toFixed(2, Decimal.ROUND_HALF_UP);
  const parts = fixed.split('.');
  const intPart = addThousandsSeparator(parts[0] ?? '0', ',');
  const fracPart = parts[1] ?? '00';

  if (code === 'USD') {
    return `${isNegative ? '-' : ''}$${intPart}.${fracPart}`;
  }

  return `${isNegative ? '-' : ''}${intPart}.${fracPart} ${code}`;
}

export function formatPercent(pctStr: string): string {
  const value = toDecimal(pctStr);
  const normalized = value.isZero() ? new Decimal(0) : value;
  return `${normalized.toFixed(2, Decimal.ROUND_HALF_UP)}%`;
}

export function formatRMultiple(rStr: string): string {
  const value = toDecimal(rStr);
  const normalized = value.isZero() ? new Decimal(0) : value;
  return `${normalized.toFixed(2, Decimal.ROUND_HALF_UP)}R`;
}

const SHORTHAND_MULTIPLIERS: Readonly<Record<string, string>> = {
  k: '1000',
  tr: '1000000',
  m: '1000000',
  ty: '1000000000',
  b: '1000000000',
};

/**
 * Parses Vietnamese shorthand money inputs into exact decimal strings using decimal.js.
 * Examples: "50k" -> "50000", "2.5tr" -> "2500000", "1ty" -> "1000000000".
 */
export function parseShorthandAmount(input: string): string {
  const cleaned = input.trim().toLowerCase().replace(/[\s_]/g, '');
  if (!cleaned) {
    throw new Error('Số tiền không được để trống');
  }

  const match = /^(-?\d+(?:\.\d+)?)(k|tr|m|ty|b)?$/.exec(cleaned);
  if (!match || !match[1]) {
    throw new Error(`Không thể phân tích số tiền: "${input}"`);
  }

  const baseStr = match[1];
  const suffix = match[2];
  const base = new Decimal(baseStr);
  const multiplierStr = suffix ? SHORTHAND_MULTIPLIERS[suffix] : '1';
  if (!multiplierStr) {
    throw new Error(`Hậu tố tiền tệ không hỗ trợ: "${suffix}"`);
  }

  const result = base.times(new Decimal(multiplierStr));
  if (!result.isFinite()) {
    throw new Error(`Số tiền không hợp lệ: "${input}"`);
  }
  if (result.isZero()) {
    return '0';
  }
  return result.toFixed();
}
