import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';

import {
  TRADE_REVIEW_QUEUE,
  TradeReviewJobPayload,
} from '../queue/queue.constants';
import { RealtimePublisherService } from '../realtime/realtime-publisher.service';
import { evaluateExecutionRiskPolicy } from '../risk/risk-policy';
import { SettingService } from '../setting/setting.service';
import { SignalCandidateEntity } from '../signal/signal-candidate.entity';
import { SignalEventEntity } from '../signal/signal-event.entity';
import { CreateTradeDto } from './dto/create-trade.dto';
import { PreviewTradeExecutionDto } from './dto/preview-trade-execution.dto';
import { TradeDetailDto } from './dto/trade-detail.dto';
import { TradeExecutionPlanDto } from './dto/trade-execution-plan.dto';
import { TradeListQueryDto } from './dto/trade-list-query.dto';
import { UpdateTradeDto } from './dto/update-trade.dto';
import { TradeExecutionEntity } from './trade-execution.entity';

@Injectable()
export class TradeService {
  constructor(
    @InjectRepository(TradeExecutionEntity)
    private readonly tradeRepository: Repository<TradeExecutionEntity>,
    @InjectRepository(SignalCandidateEntity)
    private readonly signalRepository: Repository<SignalCandidateEntity>,
    @InjectRepository(SignalEventEntity)
    private readonly signalEventRepository: Repository<SignalEventEntity>,
    @Inject(TRADE_REVIEW_QUEUE)
    private readonly tradeReviewQueue: Queue<TradeReviewJobPayload>,
    private readonly realtimePublisher: RealtimePublisherService,
    private readonly settingService: SettingService,
  ) {}

  async previewExecution(payload: PreviewTradeExecutionDto): Promise<TradeExecutionPlanDto> {
    const signal = await this.signalRepository.findOne({
      where: { signal_uuid: payload.signal_uuid },
    });

    if (!signal) {
      throw new NotFoundException('trade signal not found');
    }

    return this.buildExecutionPlan(signal);
  }

  async create(payload: CreateTradeDto): Promise<TradeDetailDto> {
    const signal = await this.signalRepository.findOne({
      where: { signal_uuid: payload.signal_uuid },
    });

    if (!signal) {
      throw new NotFoundException('trade signal not found');
    }

    if (signal.symbol !== payload.symbol || signal.direction !== payload.direction) {
      throw new ConflictException('trade payload must match the source signal');
    }
    const executionPlan = await this.buildExecutionPlan(signal);

    if (!executionPlan.can_execute) {
      throw new ConflictException(executionPlan.blockers[0] ?? 'trade is blocked by risk guard');
    }

    const existingTrade = await this.tradeRepository.findOne({
      where: { signal_uuid: payload.signal_uuid },
    });

    if (existingTrade) {
      throw new ConflictException('trade already exists for this signal');
    }

    const trade = await this.tradeRepository.save(
      this.tradeRepository.create({
        trade_uuid: this.buildTradeUuid(payload.symbol),
        signal_uuid: payload.signal_uuid,
        symbol: payload.symbol,
        direction: payload.direction,
        entered_at: new Date(payload.entered_at),
        entry_price: payload.entry_price,
        stop_loss: payload.stop_loss,
        take_profit: payload.take_profit,
        executed_by_user: true,
        followed_plan: payload.followed_plan,
        execution_notes: payload.execution_notes ?? null,
      }),
    );

    const previousStatus = signal.signal_status;
    signal.signal_status = 'entered';
    await this.signalRepository.save(signal);

    await this.signalEventRepository.save(
      this.signalEventRepository.create({
        signal_uuid: signal.signal_uuid,
        event_type: 'signal_entered',
        from_status: previousStatus,
        to_status: 'entered',
        event_time: trade.entered_at ?? new Date(),
        event_payload: {
          trade_uuid: trade.trade_uuid,
          entry_price: trade.entry_price,
          entered_at: trade.entered_at?.toISOString() ?? null,
          followed_plan: trade.followed_plan,
        },
      }),
    );
    await this.realtimePublisher.publishSignalStatusChanged({
      signal_uuid: signal.signal_uuid,
      from_status: previousStatus,
      to_status: 'entered',
      timestamp: trade.entered_at?.toISOString() ?? new Date().toISOString(),
    });

    return this.toDetailDto(trade);
  }

  async update(tradeUuid: string, payload: UpdateTradeDto): Promise<TradeDetailDto> {
    const trade = await this.tradeRepository.findOne({
      where: { trade_uuid: tradeUuid },
    });

    if (!trade) {
      throw new NotFoundException('trade not found');
    }

    trade.exited_at = payload.exited_at ? new Date(payload.exited_at) : trade.exited_at;
    trade.exit_price = payload.exit_price ?? trade.exit_price;
    trade.result_label = payload.result_label ?? trade.result_label;
    trade.pnl_amount = payload.pnl_amount ?? trade.pnl_amount;
    trade.pnl_percent = payload.pnl_percent ?? trade.pnl_percent;
    trade.rr_realized = payload.rr_realized ?? trade.rr_realized;

    const savedTrade = await this.tradeRepository.save(trade);

    if (
      savedTrade.signal_uuid &&
      savedTrade.result_label &&
      ['tp_hit', 'sl_hit', 'manual_exit'].includes(savedTrade.result_label)
    ) {
      const signal = await this.signalRepository.findOne({
        where: { signal_uuid: savedTrade.signal_uuid },
      });

      if (signal && signal.signal_status === 'entered') {
        const nextStatus = savedTrade.result_label;
        const eventType = this.mapTradeResultToEventType(nextStatus);
        signal.signal_status = nextStatus;
        await this.signalRepository.save(signal);

        await this.signalEventRepository.save(
          this.signalEventRepository.create({
            signal_uuid: signal.signal_uuid,
            event_type: eventType,
            from_status: 'entered',
            to_status: nextStatus,
            event_time: savedTrade.exited_at ?? new Date(),
            event_payload: {
              trade_uuid: savedTrade.trade_uuid,
              result_label: savedTrade.result_label,
              exit_price: savedTrade.exit_price,
              pnl_percent: savedTrade.pnl_percent,
              rr_realized: savedTrade.rr_realized,
              exited_at: savedTrade.exited_at?.toISOString() ?? null,
            },
          }),
        );

        await this.tradeReviewQueue.add('review.trade', {
          tradeUuid: savedTrade.trade_uuid,
        });
        await this.realtimePublisher.publishSignalStatusChanged({
          signal_uuid: signal.signal_uuid,
          from_status: 'entered',
          to_status: nextStatus,
          timestamp: savedTrade.exited_at?.toISOString() ?? new Date().toISOString(),
        });
        await this.realtimePublisher.publishTradeUpdated({
          trade_uuid: savedTrade.trade_uuid,
          result_label: nextStatus,
          pnl_percent: savedTrade.pnl_percent,
        });
      }
    }

    // `breakeven` is a valid trade result, but the signal lifecycle does not define a matching terminal status.
    return this.toDetailDto(savedTrade);
  }

  async list(
    query: TradeListQueryDto,
  ): Promise<{
    list: TradeDetailDto[];
    pagination: { page: number; page_size: number; total: number };
  }> {
    const page = query.page ?? 1;
    const pageSize = query.page_size ?? 20;
    const qb = this.tradeRepository.createQueryBuilder('trade');

    if (query.symbol) {
      qb.andWhere('trade.symbol = :symbol', { symbol: query.symbol });
    }

    if (query.result_label) {
      qb.andWhere('trade.result_label = :resultLabel', {
        resultLabel: query.result_label,
      });
    }

    qb.orderBy('trade.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [list, total] = await qb.getManyAndCount();

    return {
      list: list.map((item) => this.toDetailDto(item)),
      pagination: {
        page,
        page_size: pageSize,
        total,
      },
    };
  }

  async getByUuid(tradeUuid: string): Promise<TradeDetailDto> {
    const trade = await this.tradeRepository.findOne({
      where: { trade_uuid: tradeUuid },
    });

    if (!trade) {
      throw new NotFoundException('trade not found');
    }

    return this.toDetailDto(trade);
  }

  private toDetailDto(trade: TradeExecutionEntity): TradeDetailDto {
    return {
      trade_uuid: trade.trade_uuid,
      signal_uuid: trade.signal_uuid,
      symbol: trade.symbol,
      direction: trade.direction,
      entered_at: trade.entered_at?.toISOString() ?? null,
      entry_price: trade.entry_price,
      exited_at: trade.exited_at?.toISOString() ?? null,
      exit_price: trade.exit_price,
      stop_loss: trade.stop_loss,
      take_profit: trade.take_profit,
      result_label: trade.result_label,
      pnl_amount: trade.pnl_amount,
      pnl_percent: trade.pnl_percent,
      rr_realized: trade.rr_realized,
      executed_by_user: trade.executed_by_user,
      followed_plan: trade.followed_plan,
      execution_notes: trade.execution_notes,
      created_at: trade.created_at.toISOString(),
      updated_at: trade.updated_at.toISOString(),
    };
  }

  private buildTradeUuid(symbol: string): string {
    return `trade_${symbol.toLowerCase()}_${randomUUID().replace(/-/g, '').slice(0, 18)}`;
  }

  private mapTradeResultToEventType(resultLabel: string): string {
    if (resultLabel === 'tp_hit') {
      return 'signal_tp_hit';
    }

    if (resultLabel === 'sl_hit') {
      return 'signal_sl_hit';
    }

    return 'signal_manual_exit';
  }

  private async buildExecutionPlan(signal: SignalCandidateEntity): Promise<TradeExecutionPlanDto> {
    const [minRr, activeTimeframes] = await Promise.all([
      this.settingService.getMinRr(),
      this.settingService.getActiveTimeframes(),
    ]);
    const riskFlags = Array.isArray(signal.risk_flags)
      ? signal.risk_flags.filter((item): item is string => typeof item === 'string')
      : [];
    const riskDecision = evaluateExecutionRiskPolicy(
      {
        signal_status: signal.signal_status,
        direction: signal.direction,
        setup_type: signal.setup_type,
        alignment_status: signal.alignment_status,
        context_4h: signal.context_4h,
        context_1h: signal.context_1h,
        environment_label: signal.environment_label,
        rr_estimate: signal.rr_estimate,
        stop_loss: signal.stop_loss,
        position_hint: signal.position_hint,
        risk_flags: riskFlags,
        expires_at: signal.expires_at,
        available_timeframes: activeTimeframes,
      },
      minRr,
    );

    return {
      signal_uuid: signal.signal_uuid,
      symbol: signal.symbol,
      direction: signal.direction,
      can_execute: riskDecision.blockers.length === 0,
      execution_mode: 'manual_confirm',
      blockers: riskDecision.blockers,
      warnings: riskDecision.warnings,
      recommended_position_hint: riskDecision.recommendedPositionHint,
      entry_zone_low: signal.entry_zone_low,
      entry_zone_high: signal.entry_zone_high,
      suggested_entry_price: this.buildSuggestedEntryPrice(
        signal.entry_zone_low,
        signal.entry_zone_high,
      ),
      stop_loss: signal.stop_loss,
      take_profit: signal.take_profit_1,
      rr_estimate: signal.rr_estimate,
      expires_at: signal.expires_at?.toISOString() ?? null,
    };
  }

  private buildSuggestedEntryPrice(
    entryZoneLow: string | null,
    entryZoneHigh: string | null,
  ): string | null {
    if (!entryZoneLow || !entryZoneHigh) {
      return null;
    }

    const low = Number(entryZoneLow);
    const high = Number(entryZoneHigh);

    if (!Number.isFinite(low) || !Number.isFinite(high)) {
      return null;
    }

    return ((low + high) / 2).toFixed(8);
  }
}
