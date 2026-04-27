from __future__ import annotations

import asyncio
import sys
from datetime import UTC, datetime
from decimal import Decimal
from types import SimpleNamespace

from src.models import Candle, IndicatorSnapshot, StructureSnapshot
from src.repository import InMemoryAnalysisRepository
from src.runtime_state import DataSourceRuntimeState
from src.ws_client import BinanceWsClient, BinanceWsKlineEvent, BinanceWsKlineMessageParser
from src.services.realtime_scheduler import RealtimeAnalysisScheduler


def test_ws_parser_normalizes_binance_kline_payload() -> None:
    parser = BinanceWsKlineMessageParser()

    event = parser.parse_message(
        {
            'stream': 'btcusdt@kline_15m',
            'data': {
                'e': 'kline',
                's': 'BTCUSDT',
                'k': {
                    't': 1775606400000,
                    's': 'BTCUSDT',
                    'i': '15m',
                    'o': '84000.0',
                    'h': '84020.0',
                    'l': '83990.0',
                    'c': '84010.0',
                    'v': '1200.5',
                    'x': True,
                },
            },
        }
    )

    assert event == BinanceWsKlineEvent(
        symbol='BTCUSDT',
        timeframe='15m',
        candle_time=datetime(2026, 4, 8, 0, 0, tzinfo=UTC),
        open=Decimal('84000.0'),
        high=Decimal('84020.0'),
        low=Decimal('83990.0'),
        close=Decimal('84010.0'),
        volume=Decimal('1200.5'),
        closed=True,
    )


def test_scheduler_ignores_open_candles() -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        pipeline = StubPipeline()
        scheduler = RealtimeAnalysisScheduler(repository=repository, pipeline_service=pipeline)

        await scheduler.handle_event(
            BinanceWsKlineEvent(
                symbol='BTCUSDT',
                timeframe='15m',
                candle_time=datetime(2026, 4, 8, 0, 0, tzinfo=UTC),
                open=Decimal('84000'),
                high=Decimal('84020'),
                low=Decimal('83990'),
                close=Decimal('84010'),
                volume=Decimal('1200'),
                closed=False,
            )
        )
        recent = await repository.get_recent_candles('BTCUSDT', '15m', 10)

        assert recent == []
        assert pipeline.calls == []

    asyncio.run(scenario())


def test_scheduler_persists_closed_5m_candle_and_runs_light_refresh() -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        pipeline = StubPipeline()
        scheduler = RealtimeAnalysisScheduler(repository=repository, pipeline_service=pipeline)

        await scheduler.handle_event(
            BinanceWsKlineEvent(
                symbol='BTCUSDT',
                timeframe='5m',
                candle_time=datetime(2026, 4, 8, 0, 5, tzinfo=UTC),
                open=Decimal('84000'),
                high=Decimal('84020'),
                low=Decimal('83990'),
                close=Decimal('84010'),
                volume=Decimal('1200'),
                closed=True,
            )
        )
        recent = await repository.get_recent_candles('BTCUSDT', '5m', 10)

        assert recent == [
            Candle(
                symbol='BTCUSDT',
                timeframe='5m',
                candle_time=datetime(2026, 4, 8, 0, 5, tzinfo=UTC),
                open=Decimal('84000'),
                high=Decimal('84020'),
                low=Decimal('83990'),
                close=Decimal('84010'),
                volume=Decimal('1200'),
                source='binance',
            )
        ]
        assert pipeline.calls == [('light_refresh', 'BTCUSDT', '5m')]

    asyncio.run(scenario())


def test_scheduler_escalates_5m_close_into_full_analysis_for_breakout_fastpath() -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        pipeline = StubPipeline()
        scheduler = RealtimeAnalysisScheduler(repository=repository, pipeline_service=pipeline)

        await repository.save_indicator_snapshot(
            IndicatorSnapshot(
                symbol='BTCUSDT',
                timeframe='5m',
                snapshot_time=datetime(2026, 4, 8, 0, 0, tzinfo=UTC),
                ema7=Decimal('1'),
                ema21=Decimal('1'),
                ema55=Decimal('1'),
                ema100=Decimal('1'),
                ema200=Decimal('1'),
                atr=Decimal('100'),
                volatility_score=Decimal('55'),
                trend_slope_score=Decimal('60'),
                volume_sma20=Decimal('1000'),
                relative_volume=Decimal('1.1'),
                volume_trend='flat',
            )
        )
        await repository.save_structure_snapshot(
            StructureSnapshot(
                symbol='BTCUSDT',
                timeframe='15m',
                snapshot_time=datetime(2026, 4, 8, 0, 0, tzinfo=UTC),
                structure_label='uptrend_strong',
                recent_high=Decimal('84500'),
                recent_low=Decimal('83900'),
                breakout_status='breakout_confirmed',
                fake_break_status='none',
                structure_health='healthy',
                support_zone_low=Decimal('84000'),
                support_zone_high=Decimal('84100'),
                resistance_zone_low=Decimal('84300'),
                resistance_zone_high=Decimal('84400'),
                distance_to_support=Decimal('80'),
                distance_to_resistance=Decimal('40'),
            )
        )

        await scheduler.handle_event(
            BinanceWsKlineEvent(
                symbol='BTCUSDT',
                timeframe='5m',
                candle_time=datetime(2026, 4, 8, 0, 5, tzinfo=UTC),
                open=Decimal('84000'),
                high=Decimal('84020'),
                low=Decimal('83990'),
                close=Decimal('84010'),
                volume=Decimal('1200'),
                closed=True,
            )
        )

        assert pipeline.calls == [
            ('light_refresh', 'BTCUSDT', '5m'),
            ('full_analyze', 'BTCUSDT', '15m'),
        ]

    asyncio.run(scenario())


def test_scheduler_persists_closed_15m_candle_and_runs_full_analysis() -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        pipeline = StubPipeline()
        scheduler = RealtimeAnalysisScheduler(repository=repository, pipeline_service=pipeline)

        await scheduler.handle_event(
            BinanceWsKlineEvent(
                symbol='BTCUSDT',
                timeframe='15m',
                candle_time=datetime(2026, 4, 8, 0, 15, tzinfo=UTC),
                open=Decimal('84010'),
                high=Decimal('84045'),
                low=Decimal('84000'),
                close=Decimal('84040'),
                volume=Decimal('1305'),
                closed=True,
            )
        )
        recent = await repository.get_recent_candles('BTCUSDT', '15m', 10)

        assert len(recent) == 1
        assert recent[0].close == Decimal('84040')
        assert pipeline.calls == [('full_analyze', 'BTCUSDT', '15m')]

    asyncio.run(scenario())


def test_ws_client_disables_proxy_autodiscovery() -> None:
    captured: dict[str, object] = {}
    client: BinanceWsClient | None = None

    class _FakeWebSocket:
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        def __aiter__(self):
            return self

        async def __anext__(self):
            raise StopAsyncIteration

    def fake_connect(url: str, **kwargs):
        nonlocal client
        captured['url'] = url
        captured.update(kwargs)
        assert client is not None
        client._running = False  # type: ignore[attr-defined]
        return _FakeWebSocket()

    async def scenario() -> None:
        nonlocal client
        client = BinanceWsClient(
            base_url='wss://fstream.binance.com',
            symbols=['BTCUSDT'],
            timeframes=['5m'],
            on_event=_noop_event,
            runtime_state=DataSourceRuntimeState(),
        )
        original_module = sys.modules.get('websockets')
        sys.modules['websockets'] = SimpleNamespace(connect=fake_connect)

        try:
            await client.run_forever()
        finally:
            if original_module is None:
                sys.modules.pop('websockets', None)
            else:
                sys.modules['websockets'] = original_module

        assert captured['proxy'] is None

    asyncio.run(scenario())


async def _noop_event(_event: BinanceWsKlineEvent) -> None:
    return None


class StubPipeline:
    def __init__(self) -> None:
        self.calls: list[tuple[str, str, str]] = []

    async def run_light_refresh(self, symbol: str, timeframe: str) -> None:
        self.calls.append(('light_refresh', symbol, timeframe))

    async def analyze_on_closed_candle(self, symbol: str, timeframe: str) -> None:
        self.calls.append(('full_analyze', symbol, timeframe))
