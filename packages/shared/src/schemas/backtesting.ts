import Decimal from 'decimal.js';
import { z } from 'zod';
import { NonNegativeDecimalStringSchema, PositiveDecimalStringSchema } from './decimal';

export const BACKTESTING_HYPOTHETICAL_DISCLAIMER =
  'HYPOTHETICAL (GIẢ ĐỊNH LỊCH SỬ): Kết quả mô phỏng quá khứ không đảm bảo lợi nhuận tương lai và không phải khuyến nghị mua/bán.';

export const BacktestStrategyTypeSchema = z.enum(['SMA_CROSSOVER', 'MEAN_REVERSION']);
export type BacktestStrategyType = z.infer<typeof BacktestStrategyTypeSchema>;

export const BacktestEngineSourceSchema = z.enum(['PYTHON_FASTAPI', 'TS_FALLBACK']);
export type BacktestEngineSource = z.infer<typeof BacktestEngineSourceSchema>;

export const RunBacktestRequestSchema = z
  .object({
    symbol: z.string().trim().min(1).max(20),
    strategyType: BacktestStrategyTypeSchema.default('SMA_CROSSOVER'),
    days: z.coerce.number().int().min(20).max(180).default(60),
    initialCapital: PositiveDecimalStringSchema.default('100000000'),
    feePct: NonNegativeDecimalStringSchema.refine((v) => new Decimal(v).lte(new Decimal(5)), {
      message: 'Phí giao dịch không vượt quá 5%',
    }).default('0.15'),
    slippagePct: NonNegativeDecimalStringSchema.refine((v) => new Decimal(v).lte(new Decimal(5)), {
      message: 'Trượt giá không vượt quá 5%',
    }).default('0.05'),
    fastWindow: z.coerce.number().int().min(2).max(30).default(5),
    slowWindow: z.coerce.number().int().min(5).max(60).default(15),
    meanReversionDropPct: PositiveDecimalStringSchema.refine(
      (v) => new Decimal(v).lte(new Decimal(30)),
      { message: 'Ngưỡng giảm không vượt quá 30%' },
    ).default('1.5'),
    quantityPrecision: z.coerce.number().int().min(0).max(8).default(0),
  })
  .refine((data) => data.strategyType !== 'SMA_CROSSOVER' || data.fastWindow < data.slowWindow, {
    message: 'fastWindow phải nhỏ hơn slowWindow đối với SMA_CROSSOVER',
    path: ['fastWindow'],
  });
export type RunBacktestRequest = z.infer<typeof RunBacktestRequestSchema>;

export interface BacktestTradeDto {
  entryDate: string;
  exitDate: string;
  entryPrice: string;
  exitPrice: string;
  quantity: string;
  feesPaid: string;
  netPnl: string;
  returnPct: string;
}

export interface BacktestEquityPointDto {
  date: string;
  equity: string;
  drawdownPct: string;
  positionOpen: boolean;
}

export interface BacktestResultDto {
  id: string;
  symbol: string;
  strategyType: BacktestStrategyType;
  params: Record<string, string | number>;
  initialCapital: string;
  finalEquity: string;
  totalReturnPct: string;
  maxDrawdownPct: string;
  winRatePct: string;
  profitFactor: string | null;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  engineSource: BacktestEngineSource;
  trades: BacktestTradeDto[];
  equityCurve: BacktestEquityPointDto[];
  disclaimer: string;
  createdAt: string;
}

export interface BacktestHealthDto {
  pythonServiceUrl: string;
  pythonAvailable: boolean;
  activeDefaultEngine: BacktestEngineSource;
  disclaimer: string;
}
