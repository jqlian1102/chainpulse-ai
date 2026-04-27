import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { HighPrioritySignalQueryDto } from './dto/high-priority-signal-query.dto';
import { RecalculateSignalDto } from './dto/recalculate-signal.dto';
import { SkipSignalDto } from './dto/skip-signal.dto';
import {
  SIGNAL_RECALCULATE_QUEUE,
  SignalRecalculateJobPayload,
} from '../queue/queue.constants';
import { SettingService } from '../setting/setting.service';
import { SignalDetailDto } from './dto/signal-detail.dto';
import { SignalListQueryDto } from './dto/signal-list-query.dto';
import { SignalCandidateEntity } from './signal-candidate.entity';
import { SignalEventEntity } from './signal-event.entity';
import { SignalScoreBreakdownEntity } from './signal-score-breakdown.entity';

@Injectable()
export class SignalService {
  constructor(
    @InjectRepository(SignalCandidateEntity)
    private readonly signalRepository: Repository<SignalCandidateEntity>,
    @InjectRepository(SignalEventEntity)
    private readonly signalEventRepository: Repository<SignalEventEntity>,
    @InjectRepository(SignalScoreBreakdownEntity)
    private readonly signalScoreBreakdownRepository: Repository<SignalScoreBreakdownEntity>,
    @Inject(SIGNAL_RECALCULATE_QUEUE)
    private readonly signalRecalculateQueue: Queue<SignalRecalculateJobPayload>,
    private readonly settingService: SettingService,
  ) {}

  async list(
    query: SignalListQueryDto,
  ): Promise<{
    list: SignalCandidateEntity[];
    pagination: { page: number; page_size: number; total: number };
  }> {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? 20;
    const qb = this.signalRepository.createQueryBuilder('signal');

    if (query.symbol) {
      qb.andWhere('signal.symbol = :symbol', { symbol: query.symbol });
    }

    if (query.setup_type) {
      qb.andWhere('signal.setup_type = :setupType', {
        setupType: query.setup_type,
      });
    }

    if (query.direction) {
      qb.andWhere('signal.direction = :direction', { direction: query.direction });
    }

    if (query.status) {
      const statuses = query.status.split(',').map((item) => item.trim());
      qb.andWhere('signal.signal_status IN (:...statuses)', { statuses });
    }

    if (query.min_score) {
      qb.andWhere('signal.final_score >= :minScore', { minScore: query.min_score });
    }

    if (query.max_score) {
      qb.andWhere('signal.final_score <= :maxScore', { maxScore: query.max_score });
    }

    qb.orderBy('signal.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [list, total] = await qb.getManyAndCount();

    return {
      list,
      pagination: {
        page,
        page_size: pageSize,
        total,
      },
    };
  }

  async getCenterOverview(
    query: SignalListQueryDto,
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
    const [activeSymbols, signals, highPrioritySignals] = await Promise.all([
      this.settingService.getActiveSymbols().then((symbols) =>
        symbols.map((symbol) => ({
          symbol,
          base_asset: symbol.replace('USDT', ''),
          quote_asset: 'USDT',
          market_type: 'perp',
          is_active: true,
        })),
      ),
      this.list(query),
      this.getHighPriority({
        symbol: query.symbol,
      }),
    ]);

    return {
      active_symbols: activeSymbols,
      signals,
      high_priority_signals: highPrioritySignals,
    };
  }

  async getByUuid(signalUuid: string): Promise<SignalDetailDto> {
    const signal = await this.signalRepository.findOne({
      where: { signal_uuid: signalUuid },
    });

    if (!signal) {
      throw new NotFoundException('signal not found');
    }

    const scoreBreakdowns = await this.signalScoreBreakdownRepository.find({
      where: { signal_uuid: signalUuid },
      order: {
        created_at: 'ASC',
      },
    });

    return {
      signal_uuid: signal.signal_uuid,
      symbol: signal.symbol,
      setup_type: signal.setup_type,
      direction: signal.direction,
      environment_label: signal.environment_label,
      context_4h: signal.context_4h,
      context_1h: signal.context_1h,
      context_15m: signal.context_15m,
      context_5m: signal.context_5m,
      alignment_status: signal.alignment_status,
      entry_zone_low: signal.entry_zone_low,
      entry_zone_high: signal.entry_zone_high,
      stop_loss: signal.stop_loss,
      take_profit_1: signal.take_profit_1,
      take_profit_2: signal.take_profit_2,
      rr_estimate: signal.rr_estimate,
      rule_score: signal.rule_score,
      llm_score: signal.llm_score,
      final_score: signal.final_score,
      position_hint: signal.position_hint,
      signal_status: signal.signal_status,
      risk_flags: signal.risk_flags,
      score_breakdown: scoreBreakdowns.map((item) => ({
        score_item: item.score_item,
        score_value: item.score_value,
        max_value: item.max_value,
        score_source: item.score_source,
        score_reason: item.score_reason,
      })),
      do_reason: signal.do_reason,
      no_trade_reason: signal.no_trade_reason,
    };
  }

  async getEvents(signalUuid: string): Promise<SignalEventEntity[]> {
    return this.signalEventRepository.find({
      where: { signal_uuid: signalUuid },
      order: {
        event_time: 'ASC',
      },
    });
  }

  async recalculate(
    payload: RecalculateSignalDto,
  ): Promise<{
    job_id: string;
    status: string;
  }> {
    const activeSymbols = await this.settingService.getActiveSymbols();

    if (!activeSymbols.includes(payload.symbol)) {
      throw new NotFoundException('symbol not found');
    }

    const job = await this.signalRecalculateQueue.add('signal.recalculate', {
      symbol: payload.symbol,
    });

    return {
      job_id: String(job.id),
      status: 'queued',
    };
  }

  async getHighPriority(query: HighPrioritySignalQueryDto): Promise<
    Array<{
      signal_uuid: string;
      symbol: string;
      setup_type: string;
      direction: string;
      final_score: string | null;
      signal_status: string;
    }>
  > {
    const qb = this.signalRepository.createQueryBuilder('signal');

    qb.andWhere('signal.signal_status IN (:...statuses)', {
      statuses: ['watching', 'triggered'],
    }).andWhere('signal.final_score >= :minScore', {
      minScore: 80,
    });

    if (query.symbol) {
      qb.andWhere('signal.symbol = :symbol', {
        symbol: query.symbol,
      });
    }

    qb.orderBy('signal.created_at', 'DESC');

    const rows = await qb.getMany();

    return rows.map((item) => ({
      signal_uuid: item.signal_uuid,
      symbol: item.symbol,
      setup_type: item.setup_type,
      direction: item.direction,
      final_score: item.final_score,
      signal_status: item.signal_status,
    }));
  }

  async skip(signalUuid: string): Promise<SkipSignalDto> {
    const signal = await this.signalRepository.findOne({
      where: { signal_uuid: signalUuid },
    });

    if (!signal) {
      throw new NotFoundException('signal not found');
    }

    if (signal.signal_status !== 'watching') {
      throw new ConflictException('only watching signals can be skipped');
    }

    const previousStatus = signal.signal_status;
    signal.signal_status = 'user_skipped';
    await this.signalRepository.save(signal);

    // Skip is a terminal user action, so we persist a dedicated lifecycle event for the detail timeline.
    await this.signalEventRepository.save(
      this.signalEventRepository.create({
        signal_uuid: signal.signal_uuid,
        event_type: 'signal_skipped',
        from_status: previousStatus,
        to_status: signal.signal_status,
        event_time: new Date(),
        event_payload: {
          actor: 'user',
        },
      }),
    );

    return {
      signal_uuid: signal.signal_uuid,
      signal_status: signal.signal_status,
    };
  }
}
