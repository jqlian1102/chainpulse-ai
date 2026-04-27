import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import {
  TRADE_REVIEW_QUEUE,
  TradeReviewJobPayload,
} from '../queue/queue.constants';
import { RealtimePublisherService } from '../realtime/realtime-publisher.service';
import { SettingService } from '../setting/setting.service';
import { MarketCandleEntity } from '../market/market-candle.entity';
import { TradeExecutionEntity } from '../trade/trade-execution.entity';
import { SignalCandidateEntity } from './signal-candidate.entity';
import { SignalEventEntity } from './signal-event.entity';

interface MaintenanceResult {
  triggered: number;
  closed: number;
  expired: number;
}

@Injectable()
export class SignalLifecycleService {
  constructor(
    @InjectRepository(SignalCandidateEntity)
    private readonly signalRepository: Repository<SignalCandidateEntity>,
    @InjectRepository(SignalEventEntity)
    private readonly signalEventRepository: Repository<SignalEventEntity>,
    @InjectRepository(MarketCandleEntity)
    private readonly marketCandleRepository: Repository<MarketCandleEntity>,
    @InjectRepository(TradeExecutionEntity)
    private readonly tradeRepository: Repository<TradeExecutionEntity>,
    @Inject(TRADE_REVIEW_QUEUE)
    private readonly tradeReviewQueue: Queue<TradeReviewJobPayload>,
    private readonly realtimePublisher: RealtimePublisherService,
    private readonly settingService: SettingService,
  ) {}

  async runMaintenanceCycle(now = new Date()): Promise<MaintenanceResult> {
    const signalExpireHours = await this.settingService.getSignalExpireHours();
    const activeSignals = await this.signalRepository
      .createQueryBuilder('signal')
      .where('signal.signal_status IN (:...statuses)', {
        statuses: ['pushed', 'watching', 'entered'],
      })
      .orderBy('signal.created_at', 'ASC')
      .getMany();

    if (activeSignals.length === 0) {
      return {
        triggered: 0,
        closed: 0,
        expired: 0,
      };
    }

    const candlesBySymbol = new Map<string, MarketCandleEntity | null>();

    for (const symbol of new Set(activeSignals.map((item) => item.symbol))) {
      const candle = await this.marketCandleRepository.findOne({
        where: {
          symbol,
          timeframe: '5m',
        },
        order: {
          candle_time: 'DESC',
        },
      });
      candlesBySymbol.set(symbol, candle);
    }

    const result: MaintenanceResult = {
      triggered: 0,
      closed: 0,
      expired: 0,
    };

    for (const signal of activeSignals) {
      if (this.shouldExpire(signal, now, signalExpireHours)) {
        await this.markExpired(signal, now);
        result.expired += 1;
        continue;
      }

      const latestCandle = candlesBySymbol.get(signal.symbol) ?? null;

      if (!latestCandle) {
        continue;
      }

      if (signal.signal_status === 'watching' && this.hasEntryTrigger(signal, latestCandle)) {
        await this.markTriggered(signal, latestCandle);
        result.triggered += 1;
        continue;
      }

      if (signal.signal_status === 'entered') {
        const closeDecision = this.detectTradeOutcome(signal, latestCandle);

        if (closeDecision) {
          await this.closeSignalAndTrade(signal, latestCandle, closeDecision);
          result.closed += 1;
        }
      }
    }

    return result;
  }

  private shouldExpire(
    signal: SignalCandidateEntity,
    now: Date,
    signalExpireHours: number,
  ): boolean {
    if (!['pushed', 'watching'].includes(signal.signal_status)) {
      return false;
    }

    const fromCreatedAt = new Date(signal.created_at.getTime() + signalExpireHours * 3_600_000);
    const effectiveExpiresAt =
      signal.expires_at && signal.expires_at.getTime() < fromCreatedAt.getTime()
        ? signal.expires_at
        : fromCreatedAt;

    return effectiveExpiresAt.getTime() <= now.getTime();
  }

  private async markExpired(signal: SignalCandidateEntity, now: Date): Promise<void> {
    const previousStatus = signal.signal_status;
    signal.signal_status = 'expired';
    await this.signalRepository.save(signal);

    await this.signalEventRepository.save(
      this.signalEventRepository.create({
        signal_uuid: signal.signal_uuid,
        event_type: 'signal_expired',
        from_status: previousStatus,
        to_status: 'expired',
        event_time: now,
        event_payload: {
          expired_after_hours: this.readExpiredHours(signal.expires_at, signal.created_at),
        },
      }),
    );
    await this.realtimePublisher.publishSignalStatusChanged({
      signal_uuid: signal.signal_uuid,
      from_status: previousStatus,
      to_status: 'expired',
      timestamp: now.toISOString(),
    });
  }

  private async markTriggered(
    signal: SignalCandidateEntity,
    latestCandle: MarketCandleEntity,
  ): Promise<void> {
    signal.signal_status = 'triggered';
    await this.signalRepository.save(signal);

    await this.signalEventRepository.save(
      this.signalEventRepository.create({
        signal_uuid: signal.signal_uuid,
        event_type: 'signal_triggered',
        from_status: 'watching',
        to_status: 'triggered',
        event_time: latestCandle.candle_time,
        event_payload: {
          trigger_price: this.readTriggerPrice(signal, latestCandle),
          candle_time: latestCandle.candle_time.toISOString(),
        },
      }),
    );
    await this.realtimePublisher.publishSignalStatusChanged({
      signal_uuid: signal.signal_uuid,
      from_status: 'watching',
      to_status: 'triggered',
      timestamp: latestCandle.candle_time.toISOString(),
    });
  }

  private async closeSignalAndTrade(
    signal: SignalCandidateEntity,
    latestCandle: MarketCandleEntity,
    decision: {
      nextStatus: 'tp_hit' | 'sl_hit';
      exitPrice: string;
    },
  ): Promise<void> {
    const previousStatus = signal.signal_status;
    signal.signal_status = decision.nextStatus;
    await this.signalRepository.save(signal);

    const trade = await this.tradeRepository.findOne({
      where: { signal_uuid: signal.signal_uuid },
    });

    let pnlPercent: string | null = null;
    let rrRealized: string | null = null;

    if (trade && !trade.result_label) {
      pnlPercent = this.calculatePnlPercent(trade.direction, trade.entry_price, decision.exitPrice);
      rrRealized = this.calculateRrRealized(
        trade.direction,
        trade.entry_price,
        trade.stop_loss,
        decision.exitPrice,
      );

      trade.exited_at = latestCandle.candle_time;
      trade.exit_price = decision.exitPrice;
      trade.result_label = decision.nextStatus;
      trade.pnl_percent = pnlPercent;
      trade.rr_realized = rrRealized;
      await this.tradeRepository.save(trade);

      // 交易一旦真正关闭，就自动进入复盘队列，不再要求用户手动补触发。
      await this.tradeReviewQueue.add('review.trade', {
        tradeUuid: trade.trade_uuid,
      });
      await this.realtimePublisher.publishTradeUpdated({
        trade_uuid: trade.trade_uuid,
        result_label: decision.nextStatus,
        pnl_percent: pnlPercent,
      });
    }

    await this.signalEventRepository.save(
      this.signalEventRepository.create({
        signal_uuid: signal.signal_uuid,
        event_type: this.mapCloseEventType(decision.nextStatus),
        from_status: previousStatus,
        to_status: decision.nextStatus,
        event_time: latestCandle.candle_time,
        event_payload: {
          exit_price: decision.exitPrice,
          pnl_percent: pnlPercent,
          rr_realized: rrRealized,
          candle_time: latestCandle.candle_time.toISOString(),
        },
      }),
    );
    await this.realtimePublisher.publishSignalStatusChanged({
      signal_uuid: signal.signal_uuid,
      from_status: previousStatus,
      to_status: decision.nextStatus,
      timestamp: latestCandle.candle_time.toISOString(),
    });
  }

  private hasEntryTrigger(
    signal: SignalCandidateEntity,
    latestCandle: MarketCandleEntity,
  ): boolean {
    const zoneLow = this.toNumber(signal.entry_zone_low);
    const zoneHigh = this.toNumber(signal.entry_zone_high);
    const candleLow = this.toNumber(latestCandle.low);
    const candleHigh = this.toNumber(latestCandle.high);

    if (zoneLow === null || zoneHigh === null || candleLow === null || candleHigh === null) {
      return false;
    }

    return candleLow <= zoneHigh && candleHigh >= zoneLow;
  }

  private detectTradeOutcome(
    signal: SignalCandidateEntity,
    latestCandle: MarketCandleEntity,
  ): { nextStatus: 'tp_hit' | 'sl_hit'; exitPrice: string } | null {
    const candleHigh = this.toNumber(latestCandle.high);
    const candleLow = this.toNumber(latestCandle.low);
    const stopLoss = this.toNumber(signal.stop_loss);
    const takeProfit1 = this.toNumber(signal.take_profit_1);
    const takeProfit2 = this.toNumber(signal.take_profit_2);

    if (candleHigh === null || candleLow === null || stopLoss === null) {
      return null;
    }

    const direction = signal.direction;

    // 单根 K 线若同时碰到止盈和止损，先按止损处理，避免过于乐观地高估表现。
    if (direction === 'long') {
      if (candleLow <= stopLoss) {
        return { nextStatus: 'sl_hit', exitPrice: signal.stop_loss! };
      }

      if (takeProfit2 !== null && candleHigh >= takeProfit2) {
        return { nextStatus: 'tp_hit', exitPrice: signal.take_profit_2! };
      }

      if (takeProfit1 !== null && candleHigh >= takeProfit1) {
        return { nextStatus: 'tp_hit', exitPrice: signal.take_profit_1! };
      }
    } else {
      if (candleHigh >= stopLoss) {
        return { nextStatus: 'sl_hit', exitPrice: signal.stop_loss! };
      }

      if (takeProfit2 !== null && candleLow <= takeProfit2) {
        return { nextStatus: 'tp_hit', exitPrice: signal.take_profit_2! };
      }

      if (takeProfit1 !== null && candleLow <= takeProfit1) {
        return { nextStatus: 'tp_hit', exitPrice: signal.take_profit_1! };
      }
    }

    return null;
  }

  private mapCloseEventType(status: 'tp_hit' | 'sl_hit'): string {
    return status === 'tp_hit' ? 'signal_tp_hit' : 'signal_sl_hit';
  }

  private readTriggerPrice(
    signal: SignalCandidateEntity,
    latestCandle: MarketCandleEntity,
  ): string {
    const candleClose = this.toNumber(latestCandle.close);
    const zoneLow = this.toNumber(signal.entry_zone_low);
    const zoneHigh = this.toNumber(signal.entry_zone_high);

    if (candleClose !== null && zoneLow !== null && zoneHigh !== null) {
      if (candleClose >= zoneLow && candleClose <= zoneHigh) {
        return latestCandle.close;
      }

      return ((zoneLow + zoneHigh) / 2).toFixed(8);
    }

    return latestCandle.close;
  }

  private calculatePnlPercent(
    direction: string,
    entryPrice: string | null,
    exitPrice: string,
  ): string | null {
    const entry = this.toNumber(entryPrice);
    const exit = this.toNumber(exitPrice);

    if (entry === null || exit === null || entry === 0) {
      return null;
    }

    const change = direction === 'short' ? (entry - exit) / entry : (exit - entry) / entry;

    return (change * 100).toFixed(4);
  }

  private calculateRrRealized(
    direction: string,
    entryPrice: string | null,
    stopLoss: string | null,
    exitPrice: string,
  ): string | null {
    const entry = this.toNumber(entryPrice);
    const stop = this.toNumber(stopLoss);
    const exit = this.toNumber(exitPrice);

    if (entry === null || stop === null || exit === null) {
      return null;
    }

    const risk = Math.abs(entry - stop);

    if (risk === 0) {
      return null;
    }

    const reward = direction === 'short' ? entry - exit : exit - entry;

    return (reward / risk).toFixed(4);
  }

  private readExpiredHours(expiresAt: Date | null, createdAt: Date): number | null {
    if (!expiresAt) {
      return null;
    }

    return Number(((expiresAt.getTime() - createdAt.getTime()) / 3_600_000).toFixed(2));
  }

  private toNumber(value: string | null | undefined): number | null {
    if (!value) {
      return null;
    }

    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : null;
  }
}
