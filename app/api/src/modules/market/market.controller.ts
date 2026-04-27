import { Controller, Get, Query } from '@nestjs/common';

import { CandleQueryDto } from './dto/candle-query.dto';
import { MarketCandleEntity } from './market-candle.entity';
import { MarketService } from './market.service';

@Controller('market')
export class MarketController {
  constructor(private readonly marketService: MarketService) {}

  @Get('candles')
  async listCandles(@Query() query: CandleQueryDto): Promise<MarketCandleEntity[]> {
    return this.marketService.listCandles(query);
  }
}
