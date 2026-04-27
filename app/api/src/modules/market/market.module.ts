import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MarketController } from './market.controller';
import { MarketCandleEntity } from './market-candle.entity';
import { MarketService } from './market.service';

@Module({
  imports: [TypeOrmModule.forFeature([MarketCandleEntity])],
  controllers: [MarketController],
  providers: [MarketService],
  exports: [MarketService],
})
export class MarketModule {}
