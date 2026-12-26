import Decimal from 'decimal.js';
import { z } from 'zod';

const DECIMAL_STRING_REGEX = /^-?\d+(\.\d+)?$/;

function isValidDecimalString(value: string): boolean {
  if (!DECIMAL_STRING_REGEX.test(value)) {
    return false;
  }
  try {
    return new Decimal(value).isFinite();
  } catch {
    return false;
  }
}

export const DecimalStringSchema = z
  .string({
    invalid_type_error: 'Giá trị số tài chính phải là chuỗi (string), không được dùng JSON number',
    required_error: 'Giá trị số tài chính là bắt buộc',
  })
  .trim()
  .refine(isValidDecimalString, {
    message: 'Định dạng số thập phân không hợp lệ (ví dụ hợp lệ: "1500000", "12.50", "-500")',
  });

export const NonNegativeDecimalStringSchema = DecimalStringSchema.refine(
  (value) => new Decimal(value).gte(0),
  {
    message: 'Giá trị phải lớn hơn hoặc bằng 0',
  },
);

export const PositiveDecimalStringSchema = DecimalStringSchema.refine(
  (value) => new Decimal(value).gt(0),
  {
    message: 'Giá trị phải lớn hơn 0',
  },
);

export const CurrencyCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, {
    message: 'Mã tiền tệ phải theo chuẩn ISO 4217 gồm 3 chữ cái in hoa (ví dụ: VND, USD)',
  });

export const IsoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày phải có định dạng YYYY-MM-DD',
  });

export type DecimalString = z.infer<typeof DecimalStringSchema>;
export type NonNegativeDecimalString = z.infer<typeof NonNegativeDecimalStringSchema>;
export type PositiveDecimalString = z.infer<typeof PositiveDecimalStringSchema>;
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;
export type IsoDate = z.infer<typeof IsoDateSchema>;
