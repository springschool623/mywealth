import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BudgetsController } from './budgets.controller';
import { BudgetsService } from './budgets.service';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { FinancialAccountsController } from './financial-accounts.controller';
import { FinancialAccountsService } from './financial-accounts.service';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';
import { TransfersController } from './transfers.controller';

@Module({
  imports: [AuthModule],
  controllers: [
    FinancialAccountsController,
    CategoriesController,
    TransactionsController,
    TransfersController,
    BudgetsController,
  ],
  providers: [
    FinancialAccountsService,
    CategoriesService,
    TransactionsService,
    BudgetsService,
  ],
  exports: [
    FinancialAccountsService,
    CategoriesService,
    TransactionsService,
    BudgetsService,
  ],
})
export class FinanceModule {}
