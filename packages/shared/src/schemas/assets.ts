import { z } from 'zod';
import {
  AssetTypeSchema,
  LiabilityTypeSchema,
  type AssetType,
  type LiabilityType,
} from '../enums/index';
import {
  CurrencyCodeSchema,
  IsoDateSchema,
  NonNegativeDecimalStringSchema,
  PositiveDecimalStringSchema,
} from './decimal';

export const InitialValuationSchema = z.object({
  value: NonNegativeDecimalStringSchema,
  valuationDate: IsoDateSchema,
  note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').nullable().optional(),
});

export const CreateAssetRequestSchema = z.object({
  name: z
    .string({ required_error: 'Tên tài sản là bắt buộc' })
    .trim()
    .min(1, 'Tên tài sản không được để trống')
    .max(120, 'Tên tài sản tối đa 120 ký tự'),
  // Strictly forbids CASH/BANK per Net Worth SSOT (ADR-002)
  assetType: AssetTypeSchema,
  currencyCode: CurrencyCodeSchema,
  acquisitionCost: NonNegativeDecimalStringSchema.nullable().optional(),
  acquiredDate: IsoDateSchema.nullable().optional(),
  liquidityNote: z.string().trim().max(300, 'Ghi chú thanh khoản tối đa 300 ký tự').nullable().optional(),
  initialValuation: InitialValuationSchema.optional(),
});
export type CreateAssetRequest = z.infer<typeof CreateAssetRequestSchema>;

export const CreateAssetValuationRequestSchema = z.object({
  valuationDate: IsoDateSchema,
  value: NonNegativeDecimalStringSchema,
  currencyCode: CurrencyCodeSchema.optional(),
  note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').nullable().optional(),
});
export type CreateAssetValuationRequest = z.infer<typeof CreateAssetValuationRequestSchema>;

export const CreateLiabilityRequestSchema = z.object({
  name: z
    .string({ required_error: 'Tên khoản nợ là bắt buộc' })
    .trim()
    .min(1, 'Tên khoản nợ không được để trống')
    .max(120, 'Tên khoản nợ tối đa 120 ký tự'),
  liabilityType: LiabilityTypeSchema,
  currencyCode: CurrencyCodeSchema,
  currentBalance: NonNegativeDecimalStringSchema,
  interestRatePct: NonNegativeDecimalStringSchema.nullable().optional(),
  dueDate: IsoDateSchema.nullable().optional(),
  asOfDate: IsoDateSchema,
});
export type CreateLiabilityRequest = z.infer<typeof CreateLiabilityRequestSchema>;

export const UpdateLiabilityRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Tên khoản nợ không được để trống')
      .max(120, 'Tên khoản nợ tối đa 120 ký tự')
      .optional(),
    liabilityType: LiabilityTypeSchema.optional(),
    currentBalance: NonNegativeDecimalStringSchema.optional(),
    interestRatePct: NonNegativeDecimalStringSchema.nullable().optional(),
    dueDate: IsoDateSchema.nullable().optional(),
    asOfDate: IsoDateSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.liabilityType !== undefined ||
      data.currentBalance !== undefined ||
      data.interestRatePct !== undefined ||
      data.dueDate !== undefined ||
      data.asOfDate !== undefined,
    {
      message: 'Phải cung cấp ít nhất một trường cần cập nhật',
    },
  );
export type UpdateLiabilityRequest = z.infer<typeof UpdateLiabilityRequestSchema>;

export const CreateFxRateRequestSchema = z
  .object({
    baseCurrency: CurrencyCodeSchema,
    quoteCurrency: CurrencyCodeSchema,
    rate: PositiveDecimalStringSchema,
    effectiveDate: IsoDateSchema,
  })
  .refine((data) => data.baseCurrency !== data.quoteCurrency, {
    message: 'Đồng tiền cơ sở và đồng tiền định giá phải khác nhau',
    path: ['quoteCurrency'],
  });
export type CreateFxRateRequest = z.infer<typeof CreateFxRateRequestSchema>;

export interface AssetValuationDto {
  id: string;
  assetId: string;
  valuationDate: string;
  value: string;
  currencyCode: string;
  source: string;
  note: string | null;
  createdAt: string;
}

export interface AssetDto {
  id: string;
  name: string;
  assetType: AssetType;
  currencyCode: string;
  acquisitionCost: string | null;
  acquiredDate: string | null;
  liquidityNote: string | null;
  latestValuation: string | null;
  latestValuationDate: string | null;
  latestValuationSource: string;
  valuations: AssetValuationDto[];
  createdAt: string;
  updatedAt: string;
}

export interface LiabilityDto {
  id: string;
  name: string;
  liabilityType: LiabilityType;
  currencyCode: string;
  currentBalance: string;
  interestRatePct: string | null;
  dueDate: string | null;
  asOfDate: string;
  source: 'MANUAL';
  createdAt: string;
  updatedAt: string;
}

export interface FxRateDto {
  id: string;
  isSystem: boolean;
  baseCurrency: string;
  quoteCurrency: string;
  rate: string;
  effectiveDate: string;
  source: string;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}
