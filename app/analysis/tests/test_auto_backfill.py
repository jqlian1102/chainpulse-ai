from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from src.models import Candle
from src.repository import InMemoryAnalysisRepository
from src.runtime_state import DataSourceRuntimeState
from src.services.auto_backfill import AutoBackfillService, BackfillPolicy


class StubHistorySync:
    def __init__(self) -> None:
        self.calls: list[tuple[str, str, int]] = []

    async def sync_symbol_timeframe(self, symbol: str, timeframe: str, limit: int) -> dict[str, object]:
        self.calls.append((symbol, timeframe, limit))
        return {'inserted': limit, 'latest_candle_time': None}


def test_auto_backfill_triggers_on_gap_and_uses_dynamic_limit() -> None:
    async def scenario() -> None:
        repo = InMemoryAnalysisRepository()
        runtime_state = DataSourceRuntimeState()
        history = StubHistorySync()
        policy = BackfillPolicy()
        service = AutoBackfillService(
            repository=repo,
            history_sync_service=history,
            runtime_state=runtime_state,
            symbols=['BTCUSDT'],
            timeframes=['5m', '1h'],
            check_interval_seconds=999,
            policy=policy,
        )

        stale = datetime.now(UTC) - timedelta(minutes=5 * 40)
        await repo.upsert_candles(
            [
                Candle(
                    symbol='BTCUSDT',
                    timeframe='5m',
                    candle_time=stale,
                    open=Decimal('1'),
                    high=Decimal('1'),
                    low=Decimal('1'),
                    close=Decimal('1'),
                    volume=Decimal('1'),
                    source='binance',
                )
            ]
        )

        await service.run_once(reason='test')

        assert ('BTCUSDT', '5m', 500) in history.calls
        assert ('BTCUSDT', '1h', 1500) in history.calls

    asyncio.run(scenario())
