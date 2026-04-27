import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { CreateTradeDto } from './dto/create-trade.dto';
import { PreviewTradeExecutionDto } from './dto/preview-trade-execution.dto';
import { TradeDetailDto } from './dto/trade-detail.dto';
import { TradeExecutionPlanDto } from './dto/trade-execution-plan.dto';
import { TradeListQueryDto } from './dto/trade-list-query.dto';
import { UpdateTradeDto } from './dto/update-trade.dto';
import { TradeService } from './trade.service';

@Controller('trades')
export class TradeController {
  constructor(private readonly tradeService: TradeService) {}

  @Post('preview')
  async preview(@Body() payload: PreviewTradeExecutionDto): Promise<TradeExecutionPlanDto> {
    return this.tradeService.previewExecution(payload);
  }

  @Post()
  async create(@Body() payload: CreateTradeDto): Promise<TradeDetailDto> {
    return this.tradeService.create(payload);
  }

  @Patch(':trade_uuid')
  async update(
    @Param('trade_uuid') tradeUuid: string,
    @Body() payload: UpdateTradeDto,
  ): Promise<TradeDetailDto> {
    return this.tradeService.update(tradeUuid, payload);
  }

  @Get()
  async list(
    @Query() query: TradeListQueryDto,
  ): Promise<{
    list: TradeDetailDto[];
    pagination: { page: number; page_size: number; total: number };
  }> {
    return this.tradeService.list(query);
  }

  @Get(':trade_uuid')
  async getByUuid(@Param('trade_uuid') tradeUuid: string): Promise<TradeDetailDto> {
    return this.tradeService.getByUuid(tradeUuid);
  }
}
