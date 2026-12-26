import { Controller, Get, Header, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ExportCsvQuerySchema, type ExportCsvQuery } from '@mywealth/shared';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AssetsService } from '../assets/assets.service';
import { FxRatesService } from '../assets/fx-rates.service';
import { LiabilitiesService } from '../assets/liabilities.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FinancialAccountsService } from '../finance/financial-accounts.service';
import { TransactionsService } from '../finance/transactions.service';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

@Controller('exports')
@UseGuards(JwtAuthGuard)
export class ExportsController {
  constructor(
    private readonly accountsService: FinancialAccountsService,
    private readonly transactionsService: TransactionsService,
    private readonly assetsService: AssetsService,
    private readonly liabilitiesService: LiabilitiesService,
    private readonly fxRatesService: FxRatesService,
  ) {}

  @Get('full-json')
  async exportFullJson(@CurrentUser() user: AuthenticatedUser) {
    const [accounts, transactions, assets, liabilities, fxRates] = await Promise.all([
      this.accountsService.findAll(user.id),
      this.transactionsService.list(user.id, { page: 1, limit: 100 }),
      this.assetsService.findAll(user.id),
      this.liabilitiesService.findAll(user.id),
      this.fxRatesService.findAll(user.id),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      accounts,
      transactions: transactions.items,
      assets,
      liabilities,
      fxRates,
    };
  }

  @Get('csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(ExportCsvQuerySchema)) query: ExportCsvQuery,
    @Res() response: Response,
  ): Promise<void> {
    let lines: string[] = [];

    if (query.module === 'accounts') {
      const rows = await this.accountsService.findAll(user.id);
      lines = [
        'id,name,accountType,capitalBucket,currencyCode,openingBalance,openingBalanceDate,currentBalance,isActive',
        ...rows.map((r) =>
          [
            r.id,
            r.name,
            r.accountType,
            r.capitalBucket,
            r.currencyCode,
            r.openingBalance,
            r.openingBalanceDate,
            r.currentBalance,
            r.isActive,
          ]
            .map(escapeCsvCell)
            .join(','),
        ),
      ];
    } else if (query.module === 'transactions') {
      const page = await this.transactionsService.list(user.id, { page: 1, limit: 100 });
      lines = [
        'id,transactionDate,type,accountName,categoryName,amount,feeAmount,currencyCode,transferGroupId,note',
        ...page.items.map((r) =>
          [
            r.id,
            r.transactionDate,
            r.type,
            r.accountName,
            r.categoryName,
            r.amount,
            r.feeAmount,
            r.currencyCode,
            r.transferGroupId,
            r.note,
          ]
            .map(escapeCsvCell)
            .join(','),
        ),
      ];
    } else if (query.module === 'assets') {
      const rows = await this.assetsService.findAll(user.id);
      lines = [
        'id,name,assetType,currencyCode,latestValuation,latestValuationDate,latestValuationSource',
        ...rows.map((r) =>
          [
            r.id,
            r.name,
            r.assetType,
            r.currencyCode,
            r.latestValuation,
            r.latestValuationDate,
            r.latestValuationSource,
          ]
            .map(escapeCsvCell)
            .join(','),
        ),
      ];
    } else {
      const rows = await this.liabilitiesService.findAll(user.id);
      lines = [
        'id,name,liabilityType,currencyCode,currentBalance,interestRatePct,asOfDate',
        ...rows.map((r) =>
          [
            r.id,
            r.name,
            r.liabilityType,
            r.currencyCode,
            r.currentBalance,
            r.interestRatePct,
            r.asOfDate,
          ]
            .map(escapeCsvCell)
            .join(','),
        ),
      ];
    }

    response.setHeader(
      'Content-Disposition',
      `attachment; filename="mywealth-${query.module}-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    response.send(`\uFEFF${lines.join('\n')}`);
  }
}
