import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';
import { FxRatesController } from './fx-rates.controller';
import { FxRatesService } from './fx-rates.service';
import { LiabilitiesController } from './liabilities.controller';
import { LiabilitiesService } from './liabilities.service';

@Module({
  imports: [AuthModule],
  controllers: [AssetsController, LiabilitiesController, FxRatesController],
  providers: [AssetsService, LiabilitiesService, FxRatesService],
  exports: [AssetsService, LiabilitiesService, FxRatesService],
})
export class AssetsModule {}
