import { z } from 'zod';
import {
  AccountTypeSchema,
  CapitalBucketSchema,
  CategoryKindSchema,
  type AccountType,
  type CapitalBucket,
  type CategoryKind,
} from '../enums/index';
import { CurrencyCodeSchema, DecimalStringSchema, IsoDateSchema } from './decimal';

export const CreateFinancialAccountRequestSchema = z.object({
  name: z
    .string({ required_error: 'Tên tài khoản là bắt buộc' })
    .trim()
    .min(1, 'Tên tài khoản không được để trống')
    .max(120, 'Tên tài khoản tối đa 120 ký tự'),
  accountType: AccountTypeSchema,
  capitalBucket: CapitalBucketSchema,
  currencyCode: CurrencyCodeSchema,
  openingBalance: DecimalStringSchema,
  openingBalanceDate: IsoDateSchema,
  institutionName: z
    .string()
    .trim()
    .min(1, 'Tên ngân hàng/tổ chức không được để trống')
    .max(120, 'Tên ngân hàng/tổ chức tối đa 120 ký tự')
    .nullable()
    .optional(),
});
export type CreateFinancialAccountRequest = z.infer<typeof CreateFinancialAccountRequestSchema>;

// Intentionally omits openingBalance & currencyCode so historical balances are never silently overwritten
export const UpdateFinancialAccountRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Tên tài khoản không được để trống')
      .max(120, 'Tên tài khoản tối đa 120 ký tự')
      .optional(),
    accountType: AccountTypeSchema.optional(),
    capitalBucket: CapitalBucketSchema.optional(),
    institutionName: z
      .string()
      .trim()
      .min(1, 'Tên ngân hàng/tổ chức không được để trống')
      .max(120, 'Tên ngân hàng/tổ chức tối đa 120 ký tự')
      .nullable()
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.accountType !== undefined ||
      data.capitalBucket !== undefined ||
      data.institutionName !== undefined ||
      data.isActive !== undefined,
    {
      message: 'Phải cung cấp ít nhất một trường cần cập nhật',
    },
  );
export type UpdateFinancialAccountRequest = z.infer<typeof UpdateFinancialAccountRequestSchema>;

export const ReconcileFinancialAccountRequestSchema = z.object({
  actualBalance: DecimalStringSchema,
  asOfDate: IsoDateSchema.optional(),
  note: z
    .string()
    .trim()
    .max(500, 'Ghi chú tối đa 500 ký tự')
    .optional(),
});
export type ReconcileFinancialAccountRequest = z.infer<typeof ReconcileFinancialAccountRequestSchema>;

export const CreateCategoryRequestSchema = z.object({
  name: z
    .string({ required_error: 'Tên danh mục là bắt buộc' })
    .trim()
    .min(1, 'Tên danh mục không được để trống')
    .max(100, 'Tên danh mục tối đa 100 ký tự'),
  kind: CategoryKindSchema,
  parentId: z.string().uuid('parentId phải là UUID hợp lệ').nullable().optional(),
  icon: z.string().trim().max(40, 'Icon tối đa 40 ký tự').nullable().optional(),
  color: z.string().trim().max(32, 'Màu sắc tối đa 32 ký tự').nullable().optional(),
});
export type CreateCategoryRequest = z.infer<typeof CreateCategoryRequestSchema>;

export interface FinancialAccountDto {
  id: string;
  name: string;
  accountType: AccountType;
  capitalBucket: CapitalBucket;
  currencyCode: string;
  openingBalance: string;
  openingBalanceDate: string;
  currentBalance: string;
  institutionName: string | null;
  isActive: boolean;
  source: 'CALCULATED';
  createdAt: string;
  updatedAt: string;
}

export interface ReconcileFinancialAccountResultDto {
  account: FinancialAccountDto;
  adjustmentTransactionId: string | null;
  difference: string;
}

export interface CategoryDto {
  id: string;
  parentId: string | null;
  name: string;
  kind: CategoryKind;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  createdAt: string;
  children: CategoryDto[];
}
