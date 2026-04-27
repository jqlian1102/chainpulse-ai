from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient

from src.api import app, get_data_source_runtime
from src.models import Candle
from src.repository import InMemoryAnalysisRepository
from src.services.realtime_scheduler import RealtimeAnalysisScheduler
from src.ws_client import BinanceWsKlineEvent


def test_scheduler_skips_duplicate_closed_candle() -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        await repository.upsert_candles(
            [
                Candle(
                    symbol='BTCUSDT',
                    timeframe='15m',
                    candle_time=datetime(2026, 4, 8, 0, 15, tzinfo=UTC),
                    open=Decimal('84000'),
                    high=Decimal('84020'),
                    low=Decimal('83990'),
                    close=Decimal('84010'),
                    volume=Decimal('1200'),
                    source='binance',
                )
            ]
        )
        pipeline = StubPipeline()
        scheduler = RealtimeAnalysisScheduler(repository=repository, pipeline_service=pipeline)

        await scheduler.handle_event(
            BinanceWsKlineEvent(
                symbol='BTCUSDT',
                timeframe='15m',
                candle_time=datetime(2026, 4, 8, 0, 15, tzinfo=UTC),
                open=Decimal('84000'),
                high=Decimal('84020'),
                low=Decimal('83990'),
                close=Decimal('84010'),
                volume=Decimal('1200'),
                closed=True,
            )
        )

        assert pipeline.calls == []

    asyncio.run(scenario())


def test_scheduler_detects_gap_and_runs_backfill() -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        await repository.upsert_candles(
            [
                Candle(
                    symbol='BTCUSDT',
                    timeframe='15m',
                    candle_time=datetime(2026, 4, 8, 0, 0, tzinfo=UTC),
                    open=Decimal('84000'),
                    high=Decimal('84020'),
                    low=Decimal('83990'),
                    close=Decimal('84010'),
                    volume=Decimal('1200'),
                    source='binance',
                )
            ]
        )
        pipeline = StubPipeline()
        history_sync = StubHistorySync()
        scheduler = RealtimeAnalysisScheduler(
            repository=repository,
            pipeline_service=pipeline,
            history_sync_service=history_sync,
        )

        await scheduler.handle_event(
            BinanceWsKlineEvent(
                symbol='BTCUSDT',
                timeframe='15m',
                candle_time=datetime(2026, 4, 8, 0, 45, tzinfo=UTC),
                open=Decimal('84040'),
                high=Decimal('84060'),
                low=Decimal('84030'),
                close=Decimal('84055'),
                volume=Decimal('1210'),
                closed=True,
            )
        )

        assert history_sync.calls == [('BTCUSDT', '15m', 120)]

    asyncio.run(scenario())


def test_runtime_switches_to_rest_polling_when_ws_goes_idle() -> None:
    runtime = get_data_source_runtime()
    runtime.reset()
    runtime.mark_ws_connected()
    runtime.mark_ws_message_received(datetime.now(UTC) - timedelta(seconds=61))

    runtime.refresh(now=datetime.now(UTC))

    assert runtime.snapshot(now=datetime.now(UTC))['mode'] == 'rest_polling'
    assert runtime.snapshot(now=datetime.now(UTC))['status'] == 'delayed'


def test_health_returns_runtime_data_source_snapshot() -> None:
    runtime = get_data_source_runtime()
    runtime.reset()
    runtime.mark_ws_connected()
    runtime.mark_ws_message_received(datetime.now(UTC))

    client = TestClient(app)
    response = client.get('/health')

    assert response.status_code == 200
    payload = response.json()
    assert payload['data']['data_source']['mode'] == 'ws'
    assert payload['data']['data_source']['status'] == 'normal'
    assert payload['data']['data_source']['last_ws_error'] is None
    assert payload['data']['data_source']['last_rest_error'] is None


def test_runtime_snapshot_includes_recent_error_diagnostics() -> None:
    runtime = get_data_source_runtime()
    runtime.reset()
    runtime.mark_ws_disconnected()
    runtime.mark_reconnect()
    runtime.mark_ws_error('ws handshake failed')
    runtime.mark_rest_error('BTCUSDT:5m: rest poll timeout')

    snapshot = runtime.snapshot(now=datetime.now(UTC))

    assert snapshot['last_ws_error'] == 'ws handshake failed'
    assert snapshot['last_rest_error'] == 'BTCUSDT:5m: rest poll timeout'
    assert snapshot['last_ws_error_time'] is not None
    assert snapshot['last_rest_error_time'] is not None


def test_runtime_keeps_newer_market_timestamp_when_older_ws_event_arrives() -> None:
    runtime = get_data_source_runtime()
    runtime.reset()
    runtime.mark_ws_connected()

    newer = datetime(2026, 4, 12, 14, 55, tzinfo=UTC)
    older = datetime(2026, 4, 12, 12, 0, tzinfo=UTC)
    runtime.mark_ws_message_received(newer)
    runtime.mark_ws_message_received(older)

    snapshot = runtime.snapshot(now=datetime(2026, 4, 12, 14, 56, tzinfo=UTC))
    assert snapshot['last_market_data_time'] == newer.isoformat()
    assert snapshot['status'] == 'normal'


class StubPipeline:
    def __init__(self) -> None:
        self.calls: list[tuple[str, str, str]] = []

    async def run_light_refresh(self, symbol: str, timeframe: str) -> None:
        self.calls.append(('light_refresh', symbol, timeframe))

    async def analyze_on_closed_candle(self, symbol: str, timeframe: str) -> None:
        self.calls.append(('full_analyze', symbol, timeframe))


class StubHistorySync:
    def __init__(self) -> None:
        self.calls: list[tuple[str, str, int]] = []

    async def sync_symbol_timeframe(self, symbol: str, timeframe: str, limit: int) -> None:
        self.calls.append((symbol, timeframe, limit))
