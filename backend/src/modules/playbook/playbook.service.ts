import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreatePlaybookNoteRequest,
  PlaybookNoteDto,
  UpdatePlaybookNoteRequest,
} from '@mywealth/shared';
import { PrismaService } from '../../prisma/prisma.service';

interface NoteWithLinks {
  id: string;
  strategyId: string | null;
  title: string;
  noteType: string;
  contentMd: string;
  tags: string[];
  isPinned: boolean;
  createdAt: Date;
  updatedAt: Date;
  strategy: { name: string } | null;
  tradeLinks: { tradeId: string }[];
}

function mapNote(n: NoteWithLinks): PlaybookNoteDto {
  return {
    id: n.id,
    strategyId: n.strategyId,
    strategyName: n.strategy?.name ?? null,
    title: n.title,
    noteType: n.noteType,
    contentMd: n.contentMd,
    tags: n.tags,
    isPinned: n.isPinned,
    linkedTradeIds: n.tradeLinks.map((l) => l.tradeId),
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

@Injectable()
export class PlaybookService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, noteType?: string): Promise<PlaybookNoteDto[]> {
    const rows = await this.prisma.playbookNote.findMany({
      where: {
        userId,
        ...(noteType ? { noteType } : {}),
      },
      include: {
        strategy: { select: { name: true } },
        tradeLinks: { select: { tradeId: true } },
      },
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
    });
    return rows.map(mapNote);
  }

  private async validateLinkedTrades(userId: string, tradeIds: string[]): Promise<void> {
    if (tradeIds.length === 0) return;
    const found = await this.prisma.trade.findMany({
      where: { userId, id: { in: tradeIds }, deletedAt: null },
      select: { id: true },
    });
    if (found.length !== tradeIds.length) {
      throw new BadRequestException({
        code: 'INVALID_LINKED_TRADE',
        message: 'Có lệnh giao dịch liên kết không tồn tại hoặc không thuộc quyền sở hữu.',
      });
    }
  }

  async create(userId: string, dto: CreatePlaybookNoteRequest): Promise<PlaybookNoteDto> {
    await this.validateLinkedTrades(userId, dto.linkedTradeIds);

    const created = await this.prisma.playbookNote.create({
      data: {
        userId,
        strategyId: dto.strategyId ?? null,
        title: dto.title,
        noteType: dto.noteType,
        contentMd: dto.contentMd,
        tags: dto.tags,
        isPinned: dto.isPinned,
        ...(dto.linkedTradeIds.length > 0
          ? {
              tradeLinks: {
                create: dto.linkedTradeIds.map((tradeId) => ({ tradeId })),
              },
            }
          : {}),
      },
      include: {
        strategy: { select: { name: true } },
        tradeLinks: { select: { tradeId: true } },
      },
    });
    return mapNote(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdatePlaybookNoteRequest,
  ): Promise<PlaybookNoteDto> {
    const existing = await this.prisma.playbookNote.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'PLAYBOOK_NOTE_NOT_FOUND', message: 'Không tìm thấy ghi chú Playbook' });
    }
    if (dto.linkedTradeIds) {
      await this.validateLinkedTrades(userId, dto.linkedTradeIds);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.playbookNote.update({
        where: { id: existing.id },
        data: {
          ...(dto.strategyId !== undefined ? { strategyId: dto.strategyId } : {}),
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.noteType !== undefined ? { noteType: dto.noteType } : {}),
          ...(dto.contentMd !== undefined ? { contentMd: dto.contentMd } : {}),
          ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
          ...(dto.isPinned !== undefined ? { isPinned: dto.isPinned } : {}),
        },
      });
      if (dto.linkedTradeIds !== undefined) {
        await tx.playbookTradeLink.deleteMany({ where: { playbookNoteId: existing.id } });
        if (dto.linkedTradeIds.length > 0) {
          await tx.playbookTradeLink.createMany({
            data: dto.linkedTradeIds.map((tradeId) => ({
              playbookNoteId: existing.id,
              tradeId,
            })),
          });
        }
      }
    });

    const refreshed = await this.prisma.playbookNote.findUnique({
      where: { id: existing.id },
      include: {
        strategy: { select: { name: true } },
        tradeLinks: { select: { tradeId: true } },
      },
    });
    return mapNote(refreshed!);
  }
}
