import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditRecordInput {
  userId: string;
  entityType: string;
  entityId: string;
  action: string;
  beforeState?: Prisma.InputJsonValue | null;
  afterState?: Prisma.InputJsonValue | null;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditRecordInput, client?: Prisma.TransactionClient): Promise<void> {
    const db = client ?? this.prisma;
    await db.auditLog.create({
      data: {
        userId: input.userId,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        ...(input.beforeState !== undefined && input.beforeState !== null
          ? { beforeState: input.beforeState }
          : {}),
        ...(input.afterState !== undefined && input.afterState !== null
          ? { afterState: input.afterState }
          : {}),
        ipAddress: input.ipAddress ?? null,
      },
    });
  }
}
