import { Module } from '@nestjs/common';
import {
  FX_RATE_PROVIDER,
  OpenErWithFallbackFxRateProvider,
} from './fx-rate.provider';
import { MarketController } from './market.controller';
import {
  MARKET_DATA_PROVIDER,
  YahooWithFallbackMarketDataProvider,
} from './market-data.provider';
import { MarketSyncController } from './market-sync.controller';
import { MarketSyncService } from './market-sync.service';
import { MarketService } from './market.service';

@Module({
  controllers: [MarketController, MarketSyncController],
  providers: [
    MarketService,
    MarketSyncService,
    {
      provide: MARKET_DATA_PROVIDER,
      useClass: YahooWithFallbackMarketDataProvider,
    },
    {
      provide: FX_RATE_PROVIDER,
      useClass: OpenErWithFallbackFxRateProvider,
    },
  ],
  exports: [MarketService, MarketSyncService],
})
export class MarketModule {}
