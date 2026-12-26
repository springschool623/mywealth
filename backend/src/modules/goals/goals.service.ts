import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateGoalContributionRequest,
  CreateGoalRequest,
  FinancialGoalDto,
  GoalSimulationResultDto,
  SimulateGoalRequest,
} from '@mywealth/shared';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { decimalToApiString } from '../finance/account-balance.calculator';

@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<FinancialGoalDto[]> {
    const rows = await this.prisma.financialGoal.findMany({
      where: { userId },
      orderBy: { targetDate: 'asc' },
    });
    return rows.map((g) => {
      const target = new Decimal(g.targetAmount.toString());
      const current = new Decimal(g.currentAmount.toString());
      return {
        id: g.id,
        name: g.name,
        goalType: g.goalType,
        targetAmount: decimalToApiString(target),
        currentAmount: decimalToApiString(current),
        progressPct: target.gt(0)
          ? current.div(target).times(100).toFixed(2, Decimal.ROUND_HALF_UP)
          : '0.00',
        currencyCode: g.currencyCode.trim(),
        targetDate: g.targetDate.toISOString().slice(0, 10),
        inflationAssumptionPct: g.inflationAssumptionPct
          ? decimalToApiString(g.inflationAssumptionPct)
          : null,
      };
    });
  }

  async create(userId: string, dto: CreateGoalRequest): Promise<FinancialGoalDto> {
    const g = await this.prisma.financialGoal.create({
      data: {
        userId,
        name: dto.name,
        goalType: dto.goalType,
        targetAmount: new Decimal(dto.targetAmount).toFixed(8, Decimal.ROUND_HALF_UP),
        currentAmount: new Decimal(dto.currentAmount).toFixed(8, Decimal.ROUND_HALF_UP),
        currencyCode: dto.currencyCode,
        targetDate: new Date(`${dto.targetDate}T00:00:00.000Z`),
        inflationAssumptionPct: dto.inflationAssumptionPct
          ? new Decimal(dto.inflationAssumptionPct).toFixed(4, Decimal.ROUND_HALF_UP)
          : null,
      },
    });
    const list = await this.list(userId);
    return list.find((i) => i.id === g.id)!;
  }

  async addContribution(
    userId: string,
    goalId: string,
    dto: CreateGoalContributionRequest,
  ): Promise<FinancialGoalDto> {
    const goal = await this.prisma.financialGoal.findFirst({ where: { id: goalId, userId } });
    if (!goal) {
      throw new NotFoundException({ code: 'GOAL_NOT_FOUND', message: 'Không tìm thấy mục tiêu' });
    }
    const amt = new Decimal(dto.amount);
    await this.prisma.$transaction(async (tx) => {
      await tx.goalContribution.create({
        data: {
          userId,
          goalId: goal.id,
          amount: amt.toFixed(8, Decimal.ROUND_HALF_UP),
          contributionDate: new Date(`${dto.contributionDate}T00:00:00.000Z`),
          note: dto.note ?? null,
        },
      });
      const next = new Decimal(goal.currentAmount.toString()).plus(amt);
      await tx.financialGoal.update({
        where: { id: goal.id },
        data: { currentAmount: next.toFixed(8, Decimal.ROUND_HALF_UP) },
      });
    });
    const list = await this.list(userId);
    return list.find((i) => i.id === goal.id)!;
  }

  async simulate(
    userId: string,
    goalId: string,
    dto: SimulateGoalRequest,
  ): Promise<GoalSimulationResultDto> {
    const goal = await this.prisma.financialGoal.findFirst({ where: { id: goalId, userId } });
    if (!goal) {
      throw new NotFoundException({ code: 'GOAL_NOT_FOUND', message: 'Không tìm thấy mục tiêu' });
    }

    let balance = new Decimal(goal.currentAmount.toString());
    const monthlyContrib = new Decimal(dto.monthlyContribution);
    const monthlyReturn = new Decimal(dto.annualReturnAssumptionPct).div(100).div(12);
    const monthlyInflation = new Decimal(dto.inflationAssumptionPct).div(100).div(12);

    for (let i = 0; i < dto.months; i += 1) {
      balance = balance.times(new Decimal(1).plus(monthlyReturn)).plus(monthlyContrib);
    }

    const inflationFactor = new Decimal(1).plus(monthlyInflation).pow(dto.months);
    const realValue = inflationFactor.gt(0) ? balance.div(inflationFactor) : balance;
    const target = new Decimal(goal.targetAmount.toString());

    return {
      hypothetical: true,
      months: dto.months,
      startingAmount: decimalToApiString(goal.currentAmount),
      monthlyContribution: decimalToApiString(monthlyContrib),
      annualReturnAssumptionPct: dto.annualReturnAssumptionPct,
      inflationAssumptionPct: dto.inflationAssumptionPct,
      projectedNominalValue: balance.toFixed(2, Decimal.ROUND_HALF_UP),
      projectedRealValue: realValue.toFixed(2, Decimal.ROUND_HALF_UP),
      reachesTarget: realValue.gte(target),
    };
  }
}
