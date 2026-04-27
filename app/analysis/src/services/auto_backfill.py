from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from src.repository import AnalysisRepository
from src.runtime_state import DataSourceRuntimeState
from src.services.history_sync import HistorySyncService


@dataclass(frozen=True)
class BackfillPolicy:
    indicator_window: int = 200
    structure_window: int = 300
    environment_window: int = 250
    buffer: int = 200
    long_factor: int = 3


class AutoBackfillService:
    def __init__(
        self,
        *,
        repository: AnalysisRepository,
        history_sync_service: HistorySyncService,
        runtime_state: DataSourceRuntimeState,
        symbols: list[str],
        timeframes: list[str],
        check_interval_seconds: int,
        policy: BackfillPolicy | None = None,
    ) -> None:
        self.repository = repository
        self.history_sync_service = history_sync_service
        self.runtime_state = runtime_state
        self.symbols = symbols
        self.timeframes = timeframes
        self.check_interval_seconds = check_interval_seconds
        self.policy = policy or BackfillPolicy()
        self._lock = asyncio.Lock()
        self._running = True
        self._last_backfill_at: dict[str, datetime] = {}

    async def run_startup(self) -> None:
        await self.run_once(reason='startup')

    async def run_forever(self) -> None:
        while self._running:
            await asyncio.sleep(self.check_interval_seconds)
            await self.run_once(reason='scheduled')

    async def run_once(self, *, reason: str) -> None:
        if self._lock.locked():
            return
        async with self._lock:
            hot = [timeframe for timeframe in self.timeframes if timeframe in {'5m', '15m'}]
            cold = [timeframe for timeframe in self.timeframes if timeframe in {'1h', '4h'}]
            await self._run_for_timeframes(hot, reason=reason)
            await self._run_for_timeframes(cold, reason=reason)

    async def _run_for_timeframes(self, timeframes: list[str], *, reason: str) -> None:
        for symbol in self.symbols:
            for timeframe in timeframes:
                await self._check_and_backfill(symbol, timeframe, reason=reason)

    async def _check_and_backfill(self, symbol: str, timeframe: str, *, reason: str) -> None:
        now = datetime.now(UTC)
        key = f'{symbol}:{timeframe}'
        last_backfill_at = self._last_backfill_at.get(key)
        if last_backfill_at and (now - last_backfill_at).total_seconds() < 120:
            return

        latest = await self.repository.get_latest_candle_time(symbol, timeframe)
        missing = self._missing_candles(latest, timeframe, now)
        threshold = self._gap_threshold(timeframe)

        if latest is not None and missing < threshold:
            return

        limit = self._required_limit(timeframe)
        reason_label = '启动补齐' if reason == 'startup' else '断档补齐'
        detail = f'{reason_label}，缺失 {missing} 根，阈值 {threshold}'
        self.runtime_state.mark_backfill_triggered(
            reason=detail,
            symbol=symbol,
            timeframe=timeframe,
            missing=missing,
            limit=limit,
            occurred_at=now,
        )
        self.runtime_state.mark_incomplete(key)
        await self.history_sync_service.sync_symbol_timeframe(symbol, timeframe, limit)
        self.runtime_state.clear_incomplete(key)
        self._last_backfill_at[key] = now

        latest_after = await self.repository.get_latest_candle_time(symbol, timeframe)
        if latest_after:
            self.runtime_state.mark_rest_poll_success(latest_after)

    def _missing_candles(
        self,
        latest: datetime | None,
        timeframe: str,
        now: datetime,
    ) -> int:
        if latest is None:
            return self._required_limit(timeframe)

        delta = now - latest
        seconds = delta.total_seconds()
        if seconds <= 0:
            return 0
        step = _timeframe_delta(timeframe).total_seconds()
        return int(seconds // step)

    def _gap_threshold(self, timeframe: str) -> int:
        return {'5m': 30, '15m': 20, '1h': 10, '4h': 6}[timeframe]

    def _required_limit(self, timeframe: str) -> int:
        base = max(
            self.policy.indicator_window,
            self.policy.structure_window,
            self.policy.environment_window,
        ) + self.policy.buffer
        if timeframe in {'1h', '4h'}:
            return base * self.policy.long_factor
        return base

    async def aclose(self) -> None:
        self._running = False


def _timeframe_delta(timeframe: str) -> timedelta:
    mapping = {
        '5m': timedelta(minutes=5),
        '15m': timedelta(minutes=15),
        '1h': timedelta(hours=1),
        '4h': timedelta(hours=4),
    }
    return mapping[timeframe]
