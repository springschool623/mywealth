import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ImportBatchDto,
  ImportPreviewRequest,
  ImportPreviewRowDto,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

function fingerprintRow(userId: string, accountId: string, date: string, type: string, amount: string, note: string): string {
  return createHash('sha256')
    .update(`${userId}|${accountId}|${date}|${type}|${amount}|${note}`)
    .digest('hex');
}

function mapBatch(b: {
  id: string;
  module: string;
  filename: string;
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  status: string;
  previewRows: unknown;
  createdAt: Date;
}): ImportBatchDto {
  return {
    id: b.id,
    module: b.module,
    filename: b.filename,
    totalRows: b.totalRows,
    importedRows: b.importedRows,
    skippedRows: b.skippedRows,
    status: b.status,
    previewRows: Array.isArray(b.previewRows) ? (b.previewRows as ImportPreviewRowDto[]) : [],
    createdAt: b.createdAt.toISOString(),
  };
}

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listBatches(userId: string): Promise<ImportBatchDto[]> {
    const rows = await this.prisma.importBatch.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return rows.map(mapBatch);
  }

  /**
   * Expected CSV header: transactionDate,type,amount,feeAmount,note
   * Supports SHA-256 row fingerprinting to skip duplicates.
   */
  async preview(userId: string, dto: ImportPreviewRequest): Promise<ImportBatchDto> {
    const account = await this.prisma.financialAccount.findFirst({
      where: { id: dto.accountId, userId, deletedAt: null },
    });
    if (!account) {
      throw new NotFoundException({ code: 'FINANCIAL_ACCOUNT_NOT_FOUND', message: 'Không tìm thấy tài khoản' });
    }

    const lines = dto.csvContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      throw new BadRequestException({
        code: 'EMPTY_CSV',
        message: 'CSV cần có dòng tiêu đề và ít nhất 1 dòng dữ liệu.',
      });
    }

    const dataLines = lines.slice(1);
    const existingRows = await this.prisma.financeTransaction.findMany({
      where: { userId, deletedAt: null, fingerprint: { not: null } },
      select: { fingerprint: true },
    });
    const existingFingerprints = new Set(existingRows.map((r) => r.fingerprint));
    const batchFingerprints = new Set<string>();

    const previewRows: ImportPreviewRowDto[] = dataLines.map((line, idx) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const transactionDate = cols[0] ?? new Date().toISOString().slice(0, 10);
      const rawType = (cols[1] ?? 'EXPENSE').toUpperCase();
      const type: 'INCOME' | 'EXPENSE' = rawType === 'INCOME' ? 'INCOME' : 'EXPENSE';
      const amount = cols[2] && /^\d+(\.\d+)?$/.test(cols[2]) ? cols[2] : '0';
      const feeAmount = cols[3] && /^\d+(\.\d+)?$/.test(cols[3]) ? cols[3] : '0';
      const note = cols[4] ?? '';
      const fingerprint = fingerprintRow(userId, account.id, transactionDate, type, amount, note);
      const duplicate = existingFingerprints.has(fingerprint) || batchFingerprints.has(fingerprint);
      batchFingerprints.add(fingerprint);

      return {
        rowIndex: idx + 1,
        transactionDate,
        type,
        amount,
        feeAmount,
        note,
        fingerprint,
        duplicate,
      };
    });

    const fileFingerprint = createHash('sha256')
      .update(`${account.id}|${dto.csvContent}`)
      .digest('hex');

    const created = await this.prisma.importBatch.create({
      data: {
        userId,
        module: 'FINANCE',
        filename: dto.filename,
        fileFingerprint,
        totalRows: previewRows.length,
        skippedRows: previewRows.filter((r) => r.duplicate).length,
        previewRows: previewRows.map((r) => ({ ...r, accountId: account.id })),
        status: 'PREVIEW',
      },
    });

    return mapBatch(created);
  }

  async commit(userId: string, batchId: string, ipAddress?: string): Promise<ImportBatchDto> {
    const batch = await this.prisma.importBatch.findFirst({ where: { id: batchId, userId } });
    if (!batch) {
      throw new NotFoundException({ code: 'IMPORT_BATCH_NOT_FOUND', message: 'Không tìm thấy batch import' });
    }
    if (batch.status !== 'PREVIEW') {
      throw new BadRequestException({ code: 'BATCH_ALREADY_PROCESSED', message: 'Batch này đã được xử lý' });
    }

    const rawRows = (Array.isArray(batch.previewRows) ? batch.previewRows : []) as unknown as (ImportPreviewRowDto & {
      accountId?: string;
    })[];
    const toImport = rawRows.filter((r) => !r.duplicate && r.accountId && new Decimal(r.amount).gt(0));

    let importedRows = 0;
    await this.prisma.$transaction(async (tx) => {
      for (const r of toImport) {
        const account = await tx.financialAccount.findFirst({
          where: { id: r.accountId!, userId, deletedAt: null },
        });
        if (!account) continue;

        await tx.financeTransaction.create({
          data: {
            userId,
            accountId: account.id,
            type: r.type,
            amount: new Decimal(r.amount).toFixed(8, Decimal.ROUND_HALF_UP),
            feeAmount: new Decimal(r.feeAmount || '0').toFixed(8, Decimal.ROUND_HALF_UP),
            currencyCode: account.currencyCode.trim(),
            transactionDate: new Date(`${r.transactionDate}T00:00:00.000Z`),
            note: r.note || null,
            source: 'CSV_IMPORT',
            importBatchId: batch.id,
            fingerprint: r.fingerprint,
          },
        });
        importedRows += 1;
      }

      await tx.importBatch.update({
        where: { id: batch.id },
        data: {
          importedRows,
          skippedRows: rawRows.length - importedRows,
          status: 'COMMITTED',
        },
      });

      await this.audit.record(
        {
          userId,
          entityType: 'IMPORT_BATCH',
          entityId: batch.id,
          action: 'CSV_IMPORT_COMMITTED',
          afterState: { importedRows, skippedRows: rawRows.length - importedRows },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );
    });

    const refreshed = await this.prisma.importBatch.findUnique({ where: { id: batch.id } });
    return mapBatch(refreshed!);
  }

  async rollback(userId: string, batchId: string, ipAddress?: string): Promise<ImportBatchDto> {
    const batch = await this.prisma.importBatch.findFirst({ where: { id: batchId, userId } });
    if (!batch) {
      throw new NotFoundException({ code: 'IMPORT_BATCH_NOT_FOUND', message: 'Không tìm thấy batch import' });
    }
    if (batch.status !== 'COMMITTED') {
      throw new BadRequestException({
        code: 'BATCH_NOT_COMMITTED',
        message: 'Chỉ có thể rollback batch đang ở trạng thái COMMITTED.',
      });
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.financeTransaction.updateMany({
        where: { userId, importBatchId: batch.id, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.importBatch.update({
        where: { id: batch.id },
        data: { status: 'ROLLED_BACK' },
      });
      await this.audit.record(
        {
          userId,
          entityType: 'IMPORT_BATCH',
          entityId: batch.id,
          action: 'CSV_IMPORT_ROLLED_BACK',
          afterState: { rolledBackTransactions: deleted.count },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );
    });

    const refreshed = await this.prisma.importBatch.findUnique({ where: { id: batch.id } });
    return mapBatch(refreshed!);
  }
}
