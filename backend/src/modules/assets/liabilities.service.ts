import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateLiabilityRequest,
  LiabilityDto,
  LiabilityType,
  UpdateLiabilityRequest,
} from '@mywealth/shared';
import type { Liability } from '@prisma/client';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from '../finance/account-balance.calculator';

function mapLiability(row: Liability): LiabilityDto {
  return {
    id: row.id,
    name: row.name,
    liabilityType: row.liabilityType as LiabilityType,
    currencyCode: row.currencyCode.trim(),
    currentBalance: decimalToApiString(row.currentBalance),
    interestRatePct: row.interestRatePct ? decimalToApiString(row.interestRatePct) : null,
    dueDate: row.dueDate ? row.dueDate.toISOString().slice(0, 10) : null,
    asOfDate: row.asOfDate.toISOString().slice(0, 10),
    source: 'MANUAL',
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class LiabilitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(userId: string): Promise<LiabilityDto[]> {
    const rows = await this.prisma.liability.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }],
    });
    return rows.map(mapLiability);
  }

  async create(
    userId: string,
    dto: CreateLiabilityRequest,
    ipAddress?: string,
  ): Promise<LiabilityDto> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.liability.create({
        data: {
          userId,
          name: dto.name,
          liabilityType: dto.liabilityType,
          currencyCode: dto.currencyCode,
          currentBalance: new Decimal(dto.currentBalance).toFixed(8, Decimal.ROUND_HALF_UP),
          interestRatePct: dto.interestRatePct
            ? new Decimal(dto.interestRatePct).toFixed(4, Decimal.ROUND_HALF_UP)
            : null,
          dueDate: dto.dueDate ? new Date(`${dto.dueDate}T00:00:00.000Z`) : null,
          asOfDate: new Date(`${dto.asOfDate}T00:00:00.000Z`),
        },
      });

      const result = mapLiability(created);
      await this.audit.record(
        {
          userId,
          entityType: 'LIABILITY',
          entityId: created.id,
          action: 'LIABILITY_CREATED',
          afterState: {
            name: result.name,
            liabilityType: result.liabilityType,
            currencyCode: result.currencyCode,
            currentBalance: result.currentBalance,
            asOfDate: result.asOfDate,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return result;
    });
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateLiabilityRequest,
    ipAddress?: string,
  ): Promise<LiabilityDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.liability.findFirst({
        where: { id, userId, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException({
          code: 'LIABILITY_NOT_FOUND',
          message: 'Không tìm thấy khoản nợ',
        });
      }

      const beforeState = {
        name: existing.name,
        liabilityType: existing.liabilityType,
        currentBalance: decimalToApiString(existing.currentBalance),
        interestRatePct: existing.interestRatePct
          ? decimalToApiString(existing.interestRatePct)
          : null,
        dueDate: existing.dueDate ? existing.dueDate.toISOString().slice(0, 10) : null,
        asOfDate: existing.asOfDate.toISOString().slice(0, 10),
      };

      const updated = await tx.liability.update({
        where: { id: existing.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.liabilityType !== undefined ? { liabilityType: dto.liabilityType } : {}),
          ...(dto.currentBalance !== undefined
            ? {
                currentBalance: new Decimal(dto.currentBalance).toFixed(
                  8,
                  Decimal.ROUND_HALF_UP,
                ),
              }
            : {}),
          ...(dto.interestRatePct !== undefined
            ? {
                interestRatePct: dto.interestRatePct
                  ? new Decimal(dto.interestRatePct).toFixed(4, Decimal.ROUND_HALF_UP)
                  : null,
              }
            : {}),
          ...(dto.dueDate !== undefined
            ? { dueDate: dto.dueDate ? new Date(`${dto.dueDate}T00:00:00.000Z`) : null }
            : {}),
          ...(dto.asOfDate !== undefined
            ? { asOfDate: new Date(`${dto.asOfDate}T00:00:00.000Z`) }
            : {}),
        },
      });

      const result = mapLiability(updated);
      await this.audit.record(
        {
          userId,
          entityType: 'LIABILITY',
          entityId: updated.id,
          action: 'LIABILITY_UPDATED',
          beforeState,
          afterState: {
            name: result.name,
            liabilityType: result.liabilityType,
            currentBalance: result.currentBalance,
            interestRatePct: result.interestRatePct,
            dueDate: result.dueDate,
            asOfDate: result.asOfDate,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return result;
    });
  }

  async softDelete(
    userId: string,
    id: string,
    ipAddress?: string,
  ): Promise<{ deleted: true; id: string }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.liability.findFirst({
        where: { id, userId, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException({
          code: 'LIABILITY_NOT_FOUND',
          message: 'Không tìm thấy khoản nợ',
        });
      }

      const now = new Date();
      await tx.liability.update({
        where: { id: existing.id },
        data: { deletedAt: now },
      });

      await this.audit.record(
        {
          userId,
          entityType: 'LIABILITY',
          entityId: existing.id,
          action: 'LIABILITY_DELETED',
          beforeState: {
            name: existing.name,
            currentBalance: decimalToApiString(existing.currentBalance),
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
