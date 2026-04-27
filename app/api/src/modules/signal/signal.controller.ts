import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { HighPrioritySignalQueryDto } from './dto/high-priority-signal-query.dto';
import { RecalculateSignalDto } from './dto/recalculate-signal.dto';
import { SignalDetailDto } from './dto/signal-detail.dto';
import { SignalListQueryDto } from './dto/signal-list-query.dto';
import { SkipSignalDto } from './dto/skip-signal.dto';
import { SignalCandidateEntity } from './signal-candidate.entity';
import { SignalEventEntity } from './signal-event.entity';
import { SignalService } from './signal.service';

@Controller('signals')
export class SignalController {
  constructor(private readonly signalService: SignalService) {}

  @Get()
  async list(
    @Query() query: SignalListQueryDto,
  ): Promise<{
    list: SignalCandidateEntity[];
    pagination: { page: number; page_size: number; total: number };
  }> {
    return this.signalService.list(query);
  }

  @Get('overview')
  async getOverview(
    @Query() query: SignalListQueryDto,
  ): Promise<{
    active_symbols: Array<{
      symbol: string;
      base_asset: string;
      quote_asset: string;
      market_type: string;
      is_active: boolean;
    }>;
    signals: {
      list: SignalCandidateEntity[];
      pagination: { page: number; page_size: number; total: number };
    };
    high_priority_signals: Array<{
      signal_uuid: string;
      symbol: string;
      setup_type: string;
      direction: string;
      final_score: string | null;
      signal_status: string;
    }>;
  }> {
    return this.signalService.getCenterOverview(query);
  }

  @Get('latest/high-priority')
  async getHighPriority(@Query() query: HighPrioritySignalQueryDto): Promise<
    Array<{
      signal_uuid: string;
      symbol: string;
      setup_type: string;
      direction: string;
      final_score: string | null;
      signal_status: string;
    }>
  > {
    return this.signalService.getHighPriority(query);
  }

  @Get(':signal_uuid')
  async getByUuid(@Param('signal_uuid') signalUuid: string): Promise<SignalDetailDto> {
    return this.signalService.getByUuid(signalUuid);
  }

  @Get(':signal_uuid/events')
  async getEvents(
    @Param('signal_uuid') signalUuid: string,
  ): Promise<SignalEventEntity[]> {
    return this.signalService.getEvents(signalUuid);
  }

  @Post('recalculate')
  async recalculate(
    @Body() payload: RecalculateSignalDto,
  ): Promise<{
    job_id: string;
    status: string;
  }> {
    return this.signalService.recalculate(payload);
  }

  @Patch(':signal_uuid/skip')
  async skip(@Param('signal_uuid') signalUuid: string): Promise<SkipSignalDto> {
    return this.signalService.skip(signalUuid);
  }
}
