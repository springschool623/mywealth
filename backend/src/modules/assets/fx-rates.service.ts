import { Injectable } from '@nestjs/common';
import type { CreateFxRateRequest, FxRateDto } from '@mywealth/shared';
import type { FxRate } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from '../finance/account-balance.calculator';

function mapFxRate(row: FxRate): FxRateDto {
  return {
    id: row.id,
    isSystem: row.userId === null,
    baseCurrency: row.baseCurrency.trim(),
    quoteCurrency: row.quoteCurrency.trim(),
    rate: decimalToApiString(row.rate),
    effectiveDate: row.effectiveDate.toISOString().slice(0, 10),
    source: row.source,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class FxRatesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string): Promise<FxRateDto[]> {
    const rows = await this.prisma.fxRate.findMany({
      where: {
        OR: [{ userId }, { userId: null }],
      },
      orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(mapFxRate);
  }

  async create(userId: string, dto: CreateFxRateRequest): Promise<FxRateDto> {
    const created = await this.prisma.fxRate.create({
      data: {
        userId,
        baseCurrency: dto.baseCurrency,
        quoteCurrency: dto.quoteCurrency,
        rate: new Decimal(dto.rate).toFixed(8, Decimal.ROUND_HALF_UP),
        effectiveDate: new Date(`${dto.effectiveDate}T00:00:00.000Z`),
        source: 'MANUAL',
      },
    });
    return mapFxRate(created);
  }
}
