import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  AssetDto,
  AssetType,
  AssetValuationDto,
  CreateAssetRequest,
  CreateAssetValuationRequest,
} from '@mywealth/shared';
import type { Asset, AssetValuation } from '@prisma/client';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from '../finance/account-balance.calculator';

type AssetWithValuations = Asset & { valuations: AssetValuation[] };

function mapValuation(v: AssetValuation): AssetValuationDto {
  return {
    id: v.id,
    assetId: v.assetId,
    valuationDate: v.valuationDate.toISOString().slice(0, 10),
    value: decimalToApiString(v.value),
    currencyCode: v.currencyCode.trim(),
    source: v.source,
    note: v.note,
    createdAt: v.createdAt.toISOString(),
  };
}

function mapAsset(a: AssetWithValuations): AssetDto {
  const sorted = [...a.valuations].sort((x, y) => {
    const dx = x.valuationDate.toISOString().slice(0, 10);
    const dy = y.valuationDate.toISOString().slice(0, 10);
    if (dx !== dy) return dy.localeCompare(dx);
    return y.createdAt.getTime() - x.createdAt.getTime();
  });
  const latest = sorted[0] ?? null;

  return {
    id: a.id,
    name: a.name,
    assetType: a.assetType as AssetType,
    currencyCode: a.currencyCode.trim(),
    acquisitionCost: a.acquisitionCost ? decimalToApiString(a.acquisitionCost) : null,
    acquiredDate: a.acquiredDate ? a.acquiredDate.toISOString().slice(0, 10) : null,
    liquidityNote: a.liquidityNote,
    latestValuation: latest ? decimalToApiString(latest.value) : null,
    latestValuationDate: latest ? latest.valuationDate.toISOString().slice(0, 10) : null,
    latestValuationSource: latest ? latest.source : 'MANUAL',
    valuations: sorted.map(mapValuation),
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(userId: string): Promise<AssetDto[]> {
    const rows = await this.prisma.asset.findMany({
      where: { userId, deletedAt: null },
      include: {
        valuations: {
          orderBy: [{ valuationDate: 'desc' }, { createdAt: 'desc' }],
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    });
    return rows.map(mapAsset);
  }

  async create(
    userId: string,
    dto: CreateAssetRequest,
    ipAddress?: string,
  ): Promise<AssetDto> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.asset.create({
        data: {
          userId,
          name: dto.name,
          assetType: dto.assetType,
          currencyCode: dto.currencyCode,
          acquisitionCost: dto.acquisitionCost
            ? new Decimal(dto.acquisitionCost).toFixed(8, Decimal.ROUND_HALF_UP)
            : null,
          acquiredDate: dto.acquiredDate
            ? new Date(`${dto.acquiredDate}T00:00:00.000Z`)
            : null,
          liquidityNote: dto.liquidityNote ?? null,
          ...(dto.initialValuation
            ? {
                valuations: {
                  create: {
                    userId,
                    valuationDate: new Date(`${dto.initialValuation.valuationDate}T00:00:00.000Z`),
                    value: new Decimal(dto.initialValuation.value).toFixed(
                      8,
                      Decimal.ROUND_HALF_UP,
                    ),
                    currencyCode: dto.currencyCode,
                    source: 'MANUAL',
                    note: dto.initialValuation.note ?? 'Định giá ban đầu',
                  },
                },
              }
            : {}),
        },
        include: {
          valuations: {
            orderBy: [{ valuationDate: 'desc' }, { createdAt: 'desc' }],
          },
        },
      });

      const result = mapAsset(created);
      await this.audit.record(
        {
          userId,
          entityType: 'ASSET',
          entityId: created.id,
          action: 'ASSET_CREATED',
          afterState: {
            name: result.name,
            assetType: result.assetType,
            currencyCode: result.currencyCode,
            latestValuation: result.latestValuation,
            latestValuationDate: result.latestValuationDate,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return result;
    });
  }

  async addValuation(
    userId: string,
    assetId: string,
    dto: CreateAssetValuationRequest,
    ipAddress?: string,
  ): Promise<AssetDto> {
    return this.prisma.$transaction(async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { id: assetId, userId, deletedAt: null },
      });
      if (!asset) {
        throw new NotFoundException({
          code: 'ASSET_NOT_FOUND',
          message: 'Không tìm thấy tài sản thủ công',
        });
      }

      const valueRounded = new Decimal(dto.value).toFixed(8, Decimal.ROUND_HALF_UP);
      const currencyCode = dto.currencyCode ?? asset.currencyCode.trim();

      const valuation = await tx.assetValuation.create({
        data: {
          userId,
          assetId: asset.id,
          valuationDate: new Date(`${dto.valuationDate}T00:00:00.000Z`),
          value: valueRounded,
          currencyCode,
          source: 'MANUAL',
          note: dto.note ?? null,
        },
      });

      await this.audit.record(
        {
          userId,
          entityType: 'ASSET_VALUATION',
          entityId: valuation.id,
          action: 'ASSET_VALUATION_ADDED',
          afterState: {
            assetId: asset.id,
            valuationDate: dto.valuationDate,
            value: decimalToApiString(valuation.value),
            currencyCode,
            source: 'MANUAL',
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      const refreshed = await tx.asset.findUnique({
        where: { id: asset.id },
        include: {
          valuations: {
            orderBy: [{ valuationDate: 'desc' }, { createdAt: 'desc' }],
          },
        },
      });
      if (!refreshed) {
        throw new NotFoundException({
          code: 'ASSET_NOT_FOUND',
          message: 'Không tìm thấy tài sản thủ công',
        });
      }
      return mapAsset(refreshed);
    });
  }

  async softDelete(
    userId: string,
    id: string,
    ipAddress?: string,
  ): Promise<{ deleted: true; id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.asset.findFirst({
        where: { id, userId, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException({
          code: 'ASSET_NOT_FOUND',
          message: 'Không tìm thấy tài sản thủ công',
        });
      }

      const now = new Date();
      await tx.asset.update({
        where: { id: existing.id },
        data: { deletedAt: now },
      });

      await this.audit.record(
        {
          userId,
          entityType: 'ASSET',
          entityId: existing.id,
          action: 'ASSET_DELETED',
          beforeState: {
            name: existing.name,
            assetType: existing.assetType,
          },
          afterState: { deletedAt: now.toISOString() },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return { deleted: true, id: existing.id };
    });
  }
}
