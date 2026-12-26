import { Injectable } from '@nestjs/common';
import type {
  DashboardSummaryDto,
  DashboardWarningDto,
  NetWorthSnapshotDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { AssetsService } from '../assets/assets.service';
import { convertCurrencyAmount, type FxRateCandidate } from '../assets/fx.converter';
import { FxRatesService } from '../assets/fx-rates.service';
import { LiabilitiesService } from '../assets/liabilities.service';
import { decimalToApiString } from '../finance/account-balance.calculator';
import { FinancialAccountsService } from '../finance/financial-accounts.service';
import { calculateNetWorthSummary } from './net-worth.calculator';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountsService: FinancialAccountsService,
    private readonly assetsService: AssetsService,
    private readonly liabilitiesService: LiabilitiesService,
    private readonly fxRatesService: FxRatesService,
  ) {}

  async getSummary(userId: string, requestedCurrency?: string): Promise<DashboardSummaryDto> {
    const userSetting = await this.prisma.userSetting.findUnique({ where: { userId } });
    const reportingCurrency = (
      requestedCurrency ??
      userSetting?.reportingCurrency.trim() ??
      'VND'
    ).toUpperCase();
    const asOfDate = new Date().toISOString().slice(0, 10);
    const currentMonth = asOfDate.slice(0, 7);

    const [accounts, assets, liabilities, fxRateDtos, transactions] = await Promise.all([
      this.accountsService.findAll(userId),
      this.assetsService.findAll(userId),
      this.liabilitiesService.findAll(userId),
      this.fxRatesService.findAll(userId),
      this.prisma.financeTransaction.findMany({
        where: {
          userId,
          deletedAt: null,
          type: { in: ['INCOME', 'EXPENSE', 'TRANSFER_OUT'] },
        },
        select: {
          type: true,
          amount: true,
          feeAmount: true,
          currencyCode: true,
          transactionDate: true,
        },
      }),
    ]);

    const fxCandidates: FxRateCandidate[] = fxRateDtos.map((r) => ({
      userId: r.isSystem ? null : userId,
      baseCurrency: r.baseCurrency,
      quoteCurrency: r.quoteCurrency,
      rate: r.rate,
      effectiveDate: r.effectiveDate,
      source: r.source,
    }));

    const warnings: DashboardWarningDto[] = [];
    const warnedPairs = new Set<string>();

    const convert = (amount: string, fromCurrency: string, contextLabel: string): Decimal => {
      const res = convertCurrencyAmount(amount, fromCurrency, reportingCurrency, asOfDate, fxCandidates);
      if (res.missingFxRate || res.convertedAmount === null) {
        const key = `${fromCurrency}->${reportingCurrency}`;
        if (!warnedPairs.has(key)) {
          warnedPairs.add(key);
          warnings.push({
            code: 'MISSING_FX_RATE',
            message: `Thiếu tỷ giá quy đổi ${fromCurrency} → ${reportingCurrency} (tạm bỏ qua ${contextLabel} thay vì tự gán tỷ giá = 1).`,
            details: { fromCurrency, toCurrency: reportingCurrency },
          });
        }
        return new Decimal(0);
      }
      return res.convertedAmount;
    };

    let cashEmergency = new Decimal(0);
    let cashLongTerm = new Decimal(0);
    let cashTrading = new Decimal(0);

    for (const acc of accounts) {
      if (!acc.isActive) continue;
      const converted = convert(acc.currentBalance, acc.currencyCode, acc.name);
      if (acc.capitalBucket === 'EMERGENCY_SPENDING') {
        cashEmergency = cashEmergency.plus(converted);
      } else if (acc.capitalBucket === 'LONG_TERM_INVESTMENT') {
        cashLongTerm = cashLongTerm.plus(converted);
      } else if (acc.capitalBucket === 'TRADING') {
        cashTrading = cashTrading.plus(converted);
      }
    }

    let manualAssetsTotal = new Decimal(0);
    for (const asset of assets) {
      if (asset.latestValuation === null) continue;
      manualAssetsTotal = manualAssetsTotal.plus(
        convert(asset.latestValuation, asset.currencyCode, asset.name),
      );
    }

    let liabilitiesTotal = new Decimal(0);
    for (const liab of liabilities) {
      liabilitiesTotal = liabilitiesTotal.plus(
        convert(liab.currentBalance, liab.currencyCode, liab.name),
      );
    }

    // Portfolio total integrated from holdings_snapshots (Chặng 3 Net Worth SSOT)
    const holdings = await this.prisma.holdingsSnapshot.findMany({
      where: { userId },
      include: { instrument: { select: { currencyCode: true, symbol: true } } },
    });
    let portfolioTotal = new Decimal(0);
    for (const h of holdings) {
      portfolioTotal = portfolioTotal.plus(
        convert(h.marketValue.toString(), h.instrument.currencyCode.trim(), h.instrument.symbol),
      );
    }

    // Cash flow & average monthly expense (up to 3 most recent months with expense data)
    let monthlyIncome = new Decimal(0);
    let monthlyExpense = new Decimal(0);
    const expenseByMonth = new Map<string, Decimal>();

    for (const txn of transactions) {
      const m = txn.transactionDate.toISOString().slice(0, 7);
      const ccy = txn.currencyCode.trim();
      const amt = convert(txn.amount.toString(), ccy, `giao dịch ${m}`);
      const fee = convert(txn.feeAmount.toString(), ccy, `phí ${m}`);

      if (txn.type === 'INCOME' && m === currentMonth) {
        monthlyIncome = monthlyIncome.plus(amt);
      } else if (txn.type === 'EXPENSE') {
        const totalOut = amt.plus(fee);
        if (m === currentMonth) {
          monthlyExpense = monthlyExpense.plus(totalOut);
        }
        expenseByMonth.set(m, (expenseByMonth.get(m) ?? new Decimal(0)).plus(totalOut));
      } else if (txn.type === 'TRANSFER_OUT' && fee.gt(0)) {
        if (m === currentMonth) {
          monthlyExpense = monthlyExpense.plus(fee);
        }
        expenseByMonth.set(m, (expenseByMonth.get(m) ?? new Decimal(0)).plus(fee));
      }
    }

    const recentExpenseMonths = Array.from(expenseByMonth.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 3);
    let avgMonthlyExpense = new Decimal(0);
    if (recentExpenseMonths.length > 0) {
      let sum = new Decimal(0);
      for (const [, val] of recentExpenseMonths) {
        sum = sum.plus(val);
      }
      avgMonthlyExpense = sum.div(recentExpenseMonths.length);
    }

    const calc = calculateNetWorthSummary({
      cashEmergency,
      cashLongTerm,
      cashTrading,
      manualAssetsTotal,
      portfolioTotal,
      liabilitiesTotal,
      avgMonthlyExpense,
      monthlyIncome,
      monthlyExpense,
    });

    const summary: DashboardSummaryDto = {
      reportingCurrency,
      asOfDate,
      netWorth: decimalToApiString(calc.netWorth),
      totalAssets: decimalToApiString(calc.totalAssets),
      totalLiabilities: decimalToApiString(calc.totalLiabilities),
      breakdown: {
        cashTotal: decimalToApiString(calc.cashTotal),
        manualAssetsTotal: decimalToApiString(calc.manualAssetsTotal),
        portfolioTotal: decimalToApiString(calc.portfolioTotal),
      },
      capitalBuckets: {
        EMERGENCY_SPENDING: {
          amount: decimalToApiString(calc.capitalBuckets.EMERGENCY_SPENDING.amount),
          sharePct: calc.capitalBuckets.EMERGENCY_SPENDING.sharePct,
        },
        LONG_TERM_INVESTMENT: {
          amount: decimalToApiString(calc.capitalBuckets.LONG_TERM_INVESTMENT.amount),
          sharePct: calc.capitalBuckets.LONG_TERM_INVESTMENT.sharePct,
        },
        TRADING: {
          amount: decimalToApiString(calc.capitalBuckets.TRADING.amount),
          sharePct: calc.capitalBuckets.TRADING.sharePct,
        },
      },
      monthlyCashFlow: {
        month: currentMonth,
        income: decimalToApiString(monthlyIncome),
        expense: decimalToApiString(monthlyExpense),
        savingsRatePct: calc.savingsRatePct,
      },
      emergencyFundMonths: calc.emergencyFundMonths,
      warnings,
      source: 'CALCULATED',
    };

    // Persist today's snapshot idempotently
    const snapshotDate = new Date(`${asOfDate}T00:00:00.000Z`);
    await this.prisma.netWorthSnapshot.upsert({
      where: {
        userId_snapshotDate_reportingCurrency: {
          userId,
          snapshotDate,
          reportingCurrency,
        },
      },
      create: {
        userId,
        snapshotDate,
        reportingCurrency,
        cashTotal: calc.cashTotal.toFixed(8, Decimal.ROUND_HALF_UP),
        manualAssetsTotal: calc.manualAssetsTotal.toFixed(8, Decimal.ROUND_HALF_UP),
        portfolioTotal: calc.portfolioTotal.toFixed(8, Decimal.ROUND_HALF_UP),
        liabilitiesTotal: calc.totalLiabilities.toFixed(8, Decimal.ROUND_HALF_UP),
        netWorth: calc.netWorth.toFixed(8, Decimal.ROUND_HALF_UP),
        bucketBreakdown: summary.capitalBuckets as unknown as object,
      },
      update: {
        cashTotal: calc.cashTotal.toFixed(8, Decimal.ROUND_HALF_UP),
        manualAssetsTotal: calc.manualAssetsTotal.toFixed(8, Decimal.ROUND_HALF_UP),
        portfolioTotal: calc.portfolioTotal.toFixed(8, Decimal.ROUND_HALF_UP),
        liabilitiesTotal: calc.totalLiabilities.toFixed(8, Decimal.ROUND_HALF_UP),
        netWorth: calc.netWorth.toFixed(8, Decimal.ROUND_HALF_UP),
        bucketBreakdown: summary.capitalBuckets as unknown as object,
      },
    });

    return summary;
  }

  async getHistory(
    userId: string,
    range: string = '6m',
    requestedCurrency?: string,
  ): Promise<NetWorthSnapshotDto[]> {
    const userSetting = await this.prisma.userSetting.findUnique({ where: { userId } });
    const reportingCurrency = (
      requestedCurrency ??
      userSetting?.reportingCurrency.trim() ??
      'VND'
    ).toUpperCase();

    const now = new Date();
    let gteDate: Date | undefined;
    if (range === '1m') gteDate = new Date(now.getTime() - 31 * 86_400_000);
    else if (range === '3m') gteDate = new Date(now.getTime() - 92 * 86_400_000);
    else if (range === '6m') gteDate = new Date(now.getTime() - 183 * 86_400_000);
    else if (range === '1y') gteDate = new Date(now.getTime() - 366 * 86_400_000);

    const rows = await this.prisma.netWorthSnapshot.findMany({
      where: {
        userId,
        reportingCurrency,
        ...(gteDate ? { snapshotDate: { gte: gteDate } } : {}),
      },
      orderBy: { snapshotDate: 'asc' },
    });

    return rows.map((r) => ({
      snapshotDate: r.snapshotDate.toISOString().slice(0, 10),
      reportingCurrency: r.reportingCurrency.trim(),
      cashTotal: decimalToApiString(r.cashTotal),
      manualAssetsTotal: decimalToApiString(r.manualAssetsTotal),
      portfolioTotal: decimalToApiString(r.portfolioTotal),
      liabilitiesTotal: decimalToApiString(r.liabilitiesTotal),
      netWorth: decimalToApiString(r.netWorth),
    }));
  }
}
