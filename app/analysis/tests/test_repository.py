import asyncio
from datetime import datetime
from decimal import Decimal

from src.models import (
    Candle,
    EnvironmentSnapshot,
    IndicatorSnapshot,
    SignalCandidate,
    SignalScore,
    StructureSnapshot,
)
from src.repository import (
    ENVIRONMENT_SNAPSHOT_REQUIRED_COLUMNS,
    INDICATOR_SNAPSHOT_REQUIRED_COLUMNS,
    InMemoryAnalysisRepository,
    PostgresAnalysisRepository,
    _build_environment_snapshot_upsert_query,
    _build_indicator_snapshot_upsert_query,
    _resolve_environment_snapshot_columns,
    _resolve_indicator_snapshot_columns,
    _row_to_environment_snapshot,
    _row_to_indicator_snapshot,
)


def test_in_memory_repository_persists_snapshots_and_signals(
    uptrend_candles: list[dict[str, object]],
) -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        candles = [Candle(**item) for item in uptrend_candles]

        await repository.upsert_candles(candles)
        recent = await repository.get_recent_candles('BTCUSDT', '15m', 10)

        assert len(recent) == 10
        assert recent[-1].close > recent[0].close

        indicator = IndicatorSnapshot(
            symbol='BTCUSDT',
            timeframe='15m',
            snapshot_time=candles[-1].candle_time,
            ema7=Decimal('84270'),
            ema21=Decimal('84150'),
            ema55=Decimal('83990'),
            ema100=Decimal('83720'),
            ema200=Decimal('83040'),
            atr=Decimal('118.4'),
            volatility_score=Decimal('64.1'),
            trend_slope_score=Decimal('70.3'),
            volume_sma20=Decimal('5000'),
            relative_volume=Decimal('1.1'),
            volume_trend='flat',
        )
        structure = StructureSnapshot(
            symbol='BTCUSDT',
            timeframe='15m',
            snapshot_time=candles[-1].candle_time,
            structure_label='pullback_in_uptrend',
            recent_high=Decimal('84320'),
            recent_low=Decimal('84080'),
            breakout_status='breakout_pending',
            fake_break_status='fake_breakdown',
            structure_health='healthy',
            support_zone_low=Decimal('84120'),
            support_zone_high=Decimal('84180'),
            resistance_zone_low=Decimal('84310'),
            resistance_zone_high=Decimal('84380'),
            distance_to_support=Decimal('95'),
            distance_to_resistance=Decimal('88'),
        )
        environment = EnvironmentSnapshot(
            symbol='BTCUSDT',
            snapshot_time=candles[-1].candle_time,
            environment_label='uptrend_strong',
            environment_confidence=Decimal('82.4'),
            strategy_bias='long',
            trade_permission=True,
            no_trade_reason=None,
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='pullback_in_uptrend',
            context_5m='trigger_pending',
            alignment_status='mostly_aligned',
            alignment_confidence='high',
            risk_level='low',
        )
        candidate = SignalCandidate(
            signal_uuid='sig_test_001',
            symbol='BTCUSDT',
            setup_type='trend_pullback',
            direction='long',
            environment_label='uptrend_strong',
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='pullback_in_uptrend',
            context_5m='trigger_pending',
            alignment_status='mostly_aligned',
            trigger_status='trigger_pending',
            invalidation_status='support_loss',
            entry_zone_low=Decimal('84120'),
            entry_zone_high=Decimal('84160'),
            stop_loss=Decimal('83960'),
            take_profit_1=Decimal('84520'),
            take_profit_2=Decimal('84880'),
            rr_estimate=Decimal('1.8'),
            confidence_level='high',
            position_hint='medium',
            push_decision=False,
            signal_status='created',
            risk_flags=['trend_intact'],
            score_breakdown={},
            do_reason='fixture',
            no_trade_reason=None,
            expires_at=None,
        )
        score = SignalScore(
            signal_uuid='sig_test_001',
            symbol='BTCUSDT',
            timeframe='15m',
            rule_score=Decimal('74'),
            llm_score=None,
            final_score=Decimal('74'),
            position_hint='medium',
            signal_status='scored',
            score_breakdown={
                'environment': Decimal('18'),
                'structure': Decimal('15'),
                'location': Decimal('16'),
                'trigger': Decimal('13'),
                'risk_adjust': Decimal('12'),
            },
        )

        await repository.save_indicator_snapshot(indicator)
        await repository.save_structure_snapshot(structure)
        await repository.save_environment_snapshot(environment)
        await repository.create_signal_candidate(candidate)
        await repository.save_signal_score(score)

        latest_indicator = await repository.get_latest_indicator_snapshot('BTCUSDT', '15m')
        latest_structure = await repository.get_latest_structure_snapshot('BTCUSDT', '15m')
        latest_environment = await repository.get_latest_environment_snapshot('BTCUSDT')
        events = await repository.list_signal_events('sig_test_001')
        breakdowns = await repository.list_score_breakdowns('sig_test_001')

        assert latest_indicator is not None
        assert latest_structure is not None
        assert latest_environment is not None
        assert len(events) >= 2
        assert len(breakdowns) == 5

    asyncio.run(scenario())


def test_postgres_repository_serializes_signal_candidate_json_payloads() -> None:
    class FakeCursor:
        def __init__(self) -> None:
            self.executions: list[tuple[str, object]] = []

        async def __aenter__(self) -> 'FakeCursor':
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def execute(self, query: str, params: object) -> None:
            self.executions.append((query, params))

    class FakeConnection:
        def __init__(self, cursor: FakeCursor) -> None:
            self.cursor_instance = cursor
            self.committed = False

        async def __aenter__(self) -> 'FakeConnection':
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        def cursor(self, *args, **kwargs) -> FakeCursor:
            return self.cursor_instance

        async def commit(self) -> None:
            self.committed = True

    async def scenario() -> None:
        cursor = FakeCursor()
        connection = FakeConnection(cursor)
        repository = PostgresAnalysisRepository('postgresql://example')
        repository._connect = _fake_connect(connection)  # type: ignore[method-assign]

        candidate = SignalCandidate(
            signal_uuid='sig_test_pg_001',
            symbol='BTCUSDT',
            setup_type='trend_pullback',
            direction='long',
            environment_label='uptrend_strong',
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='pullback_in_uptrend',
            context_5m='trigger_pending',
            alignment_status='mostly_aligned',
            trigger_status='trigger_pending',
            invalidation_status='support_loss',
            entry_zone_low=Decimal('84120'),
            entry_zone_high=Decimal('84160'),
            stop_loss=Decimal('83960'),
            take_profit_1=Decimal('84520'),
            take_profit_2=Decimal('84880'),
            rr_estimate=Decimal('1.8'),
            confidence_level='high',
            position_hint='medium',
            push_decision=False,
            signal_status='created',
            risk_flags=['trend_intact'],
            score_breakdown={'environment': Decimal('18')},
            do_reason='fixture',
            no_trade_reason=None,
            expires_at=None,
        )

        await repository.create_signal_candidate(candidate)

        payload = cursor.executions[0][1]
        event_params = cursor.executions[1][1]
        assert isinstance(payload, dict)
        assert payload['risk_flags'].obj == ['trend_intact']
        assert payload['score_breakdown'].obj == {'environment': '18'}
        assert isinstance(event_params, tuple)
        assert event_params[4].obj == {'setup_type': 'trend_pullback'}
        assert connection.committed is True

    asyncio.run(scenario())


def test_postgres_repository_serializes_signal_score_json_payloads() -> None:
    class FakeCursor:
        def __init__(self) -> None:
            self.executions: list[tuple[str, object]] = []

        async def __aenter__(self) -> 'FakeCursor':
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        async def execute(self, query: str, params: object) -> None:
            self.executions.append((query, params))

    class FakeConnection:
        def __init__(self, cursor: FakeCursor) -> None:
            self.cursor_instance = cursor
            self.committed = False

        async def __aenter__(self) -> 'FakeConnection':
            return self

        async def __aexit__(self, exc_type, exc, tb) -> None:
            return None

        def cursor(self, *args, **kwargs) -> FakeCursor:
            return self.cursor_instance

        async def commit(self) -> None:
            self.committed = True

    async def scenario() -> None:
        cursor = FakeCursor()
        connection = FakeConnection(cursor)
        repository = PostgresAnalysisRepository('postgresql://example')
        repository._connect = _fake_connect(connection)  # type: ignore[method-assign]

        score = SignalScore(
            signal_uuid='sig_test_pg_002',
            symbol='BTCUSDT',
            timeframe='15m',
            rule_score=Decimal('74'),
            llm_score=None,
            final_score=Decimal('74'),
            position_hint='medium',
            signal_status='scored',
            score_breakdown={
                'environment': Decimal('18'),
                'structure': Decimal('15'),
            },
        )

        await repository.save_signal_score(score)

        update_params = cursor.executions[0][1]
        event_params = cursor.executions[-1][1]
        assert isinstance(update_params, tuple)
        assert update_params[5].obj == {
            'environment': '18',
            'structure': '15',
        }
        assert isinstance(event_params, tuple)
        assert event_params[4].obj == {'rule_score': '74'}
        assert connection.committed is True

    asyncio.run(scenario())


def test_indicator_snapshot_query_omits_legacy_missing_volume_columns() -> None:
    columns = _resolve_indicator_snapshot_columns(INDICATOR_SNAPSHOT_REQUIRED_COLUMNS)
    query = _build_indicator_snapshot_upsert_query(columns)

    assert 'volume_sma20' not in query
    assert 'relative_volume' not in query
    assert 'volume_trend' not in query
    assert 'trend_slope_score = EXCLUDED.trend_slope_score' in query


def test_indicator_snapshot_row_defaults_legacy_volume_fields() -> None:
    snapshot = _row_to_indicator_snapshot(
        {
            'symbol': 'BTCUSDT',
            'timeframe': '15m',
            'snapshot_time': datetime(2026, 4, 19, 0, 0, 0),
            'ema7': Decimal('84270'),
            'ema21': Decimal('84150'),
            'ema55': Decimal('83990'),
            'ema100': Decimal('83720'),
            'ema200': Decimal('83040'),
            'atr': Decimal('118.4'),
            'volatility_score': Decimal('64.1'),
            'trend_slope_score': Decimal('70.3'),
        }
    )

    assert snapshot.volume_sma20 == Decimal('0')
    assert snapshot.relative_volume == Decimal('1')
    assert snapshot.volume_trend == 'flat'


def test_environment_snapshot_query_omits_legacy_alignment_confidence_column() -> None:
    columns = _resolve_environment_snapshot_columns(ENVIRONMENT_SNAPSHOT_REQUIRED_COLUMNS)
    query = _build_environment_snapshot_upsert_query(columns)

    assert 'alignment_confidence' not in query
    assert 'risk_level = EXCLUDED.risk_level' in query


def test_environment_snapshot_row_infers_legacy_alignment_confidence() -> None:
    snapshot = _row_to_environment_snapshot(
        {
            'symbol': 'BTCUSDT',
            'snapshot_time': datetime(2026, 4, 19, 0, 0, 0),
            'environment_label': 'uptrend_strong',
            'environment_confidence': Decimal('85'),
            'strategy_bias': 'long',
            'trade_permission': True,
            'no_trade_reason': None,
            'context_4h': 'uptrend_strong',
            'context_1h': 'uptrend_strong',
            'context_15m': 'pullback_in_uptrend',
            'context_5m': 'trigger_confirmed',
            'alignment_status': 'fully_aligned',
            'risk_level': 'low',
        }
    )

    assert snapshot.alignment_confidence == 'high'


def _fake_connect(connection: object):
    async def fake_connect():
        return connection

    return fake_connect
