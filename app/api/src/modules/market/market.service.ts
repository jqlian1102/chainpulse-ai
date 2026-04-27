import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { CandleQueryDto } from './dto/candle-query.dto';
import { MarketCandleEntity } from './market-candle.entity';

@Injectable()
export class MarketService {
  constructor(
    @InjectRepository(MarketCandleEntity)
    private readonly candleRepository: Repository<MarketCandleEntity>,
  ) {}

  async listCandles(query: CandleQueryDto): Promise<MarketCandleEntity[]> {
    return this.candleRepository.find({
      where: {
        symbol: query.symbol,
        timeframe: query.timeframe,
      },
      order: {
        candle_time: 'DESC',
      },
      take: query.limit,
    });
  }
}
