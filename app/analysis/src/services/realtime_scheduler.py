from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from typing import Protocol

from src.models import Candle
from src.repository import AnalysisRepository
from src.runtime_state import DataSourceRuntimeState
from src.ws_client import BinanceWsKlineEvent


class RealtimePipeline(Protocol):
    async def run_light_refresh(self, symbol: str, timeframe: str) -> None: ...
    async def analyze_on_closed_candle(self, symbol: str, timeframe: str) -> None: ...


class RealtimeHistorySync(Protocol):
    async def sync_symbol_timeframe(self, symbol: str, timeframe: str, limit: int) -> dict[str, object]: ...


class RealtimeAnalysisScheduler:
    def __init__(
        self,
        repository: AnalysisRepository,
        pipeline_service: RealtimePipeline,
        history_sync_service: RealtimeHistorySync | None = None,
        runtime_state: DataSourceRuntimeState | None = None,
        gap_backfill_limit: int = 120,
    ) -> None:
        self.repository = repository
        self.pipeline_service = pipeline_service
        self.history_sync_service = history_sync_service
        self.runtime_state = runtime_state
        self.gap_backfill_limit = gap_backfill_limit

    async def handle_event(self, event: BinanceWsKlineEvent) -> None:
        # Open candles are intentionally ignored in this slice until Redis realtime cache is added.
        if not event.closed:
            return

        latest_candles = await self.repository.get_recent_candles(event.symbol, event.timeframe, 1)
        latest_candle = latest_candles[-1] if latest_candles else None

        # Closed candles can be replayed by REST fallback, so duplicates should not run the pipeline twice.
        if latest_candle and latest_candle.candle_time == event.candle_time:
            return

        if latest_candle:
            expected_delta = _timeframe_delta(event.timeframe)
            expected_next = latest_candle.candle_time + expected_delta

            if event.candle_time > expected_next and self.history_sync_service:
                stream_key = f'{event.symbol}:{event.timeframe}'

                # When a gap appears, we backfill first so indicators and structure stay based on contiguous candles.
                try:
                    if self.runtime_state:
                        self.runtime_state.mark_incomplete(stream_key)
                    await self.history_sync_service.sync_symbol_timeframe(
                        event.symbol,
                        event.timeframe,
                        self.gap_backfill_limit,
                    )
                    if self.runtime_state:
                        self.runtime_state.clear_incomplete(stream_key)
                except Exception:
                    if self.runtime_state:
                        self.runtime_state.mark_incomplete(stream_key)
                    return

        await self.repository.upsert_candles(
            [
                Candle(
                    symbol=event.symbol,
                    timeframe=event.timeframe,
                    candle_time=event.candle_time,
                    open=event.open,
                    high=event.high,
                    low=event.low,
                    close=event.close,
                    volume=event.volume,
                    source='binance',
                )
            ]
        )

        # `5m` only refreshes the lightweight state; higher frames trigger the full rule pipeline.
        if event.timeframe == '5m':
            await self.pipeline_service.run_light_refresh(event.symbol, event.timeframe)
            if await self._should_run_fastpath_analysis(event.symbol):
                await self.pipeline_service.analyze_on_closed_candle(event.symbol, '15m')
            return

        await self.pipeline_service.analyze_on_closed_candle(event.symbol, event.timeframe)

    async def _should_run_fastpath_analysis(self, symbol: str) -> bool:
        indicator_5m = await self.repository.get_latest_indicator_snapshot(symbol, '5m')
        structure_15m = await self.repository.get_latest_structure_snapshot(symbol, '15m')

        if indicator_5m is None or structure_15m is None:
            return False

        if indicator_5m.trend_slope_score < Decimal('55'):
            return False

        breakout_live = structure_15m.breakout_status in {
            'breakout_confirmed',
            'breakdown_confirmed',
        }
        fake_break_live = structure_15m.fake_break_status in {
            'fake_breakout',
            'fake_breakdown',
        }

        return breakout_live or fake_break_live


def _timeframe_delta(timeframe: str) -> timedelta:
    mapping = {
        '5m': timedelta(minutes=5),
        '15m': timedelta(minutes=15),
        '1h': timedelta(hours=1),
        '4h': timedelta(hours=4),
    }
    return mapping[timeframe]
