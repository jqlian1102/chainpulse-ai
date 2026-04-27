import asyncio
from datetime import datetime
from decimal import Decimal

import src.services.pipeline as pipeline_module
from src.models import (
    AnalyzeCommand,
    Candle,
    EnvironmentSnapshot,
    IndicatorSnapshot,
    SignalCandidate,
    SignalScore,
    StructureSnapshot,
)
from src.repository import InMemoryAnalysisRepository
from src.services.history_sync import HistorySyncService
from src.services.pipeline import AnalysisPipelineService


def test_pipeline_persists_snapshots_signal_and_score(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()

        for _timeframe, raw_candles in multi_timeframe_candles.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

        service = AnalysisPipelineService(repository=repository)
        result = await service.analyze(
            AnalyzeCommand(
                symbol='BTCUSDT',
                timeframe='15m',
                trigger='manual',
                sync_history=False,
                history_limit=0,
                timeframes=None,
            )
        )

        latest_indicator = await repository.get_latest_indicator_snapshot('BTCUSDT', '15m')
        latest_structure = await repository.get_latest_structure_snapshot('BTCUSDT', '15m')
        latest_environment = await repository.get_latest_environment_snapshot('BTCUSDT')
        signals = await repository.list_signals('BTCUSDT')
        breakdowns = await repository.list_score_breakdowns(signals[0].signal_uuid)

        assert result.accepted is True
        assert latest_indicator is not None
        assert latest_structure is not None
        assert latest_environment is not None
        assert len(signals) == 1
        assert signals[0].setup_type == 'trend_pullback'
        assert signals[0].signal_status in {'scored', 'invalidated'}
        assert len(breakdowns) == 6

    asyncio.run(scenario())


def test_pipeline_selects_breakout_confirm_when_pullback_is_not_valid(
    breakout_multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()

        for _timeframe, raw_candles in breakout_multi_timeframe_candles.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

        service = AnalysisPipelineService(repository=repository)
        result = await service.analyze(
            AnalyzeCommand(
                symbol='BTCUSDT',
                timeframe='15m',
                trigger='manual',
                sync_history=False,
                history_limit=0,
                timeframes=None,
            )
        )

        signals = await repository.list_signals('BTCUSDT')
        breakdowns = await repository.list_score_breakdowns(signals[0].signal_uuid)

        assert result.accepted is True
        assert len(signals) == 1
        assert signals[0].setup_type == 'breakout_confirm'
        assert signals[0].signal_status in {'scored', 'invalidated'}
        assert len(breakdowns) == 6

    asyncio.run(scenario())


def test_pipeline_selects_fake_break_reversal_when_reclaim_setup_is_present(
    fake_break_multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()

        for _timeframe, raw_candles in fake_break_multi_timeframe_candles.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

        service = AnalysisPipelineService(repository=repository)
        result = await service.analyze(
            AnalyzeCommand(
                symbol='BTCUSDT',
                timeframe='15m',
                trigger='manual',
                sync_history=False,
                history_limit=0,
                timeframes=None,
            )
        )

        signals = await repository.list_signals('BTCUSDT')
        fake_break_signals = [
            signal for signal in signals if signal.setup_type == 'fake_break_reversal'
        ]
        breakdowns = await repository.list_score_breakdowns(fake_break_signals[0].signal_uuid)

        assert result.accepted is True
        assert len(fake_break_signals) == 1
        assert result.candidate is not None
        assert result.candidate.setup_type in {'fake_break_reversal', 'breakout_confirm'}
        assert fake_break_signals[0].signal_status in {'scored', 'invalidated'}
        assert len(breakdowns) == 7

    asyncio.run(scenario())


def test_pipeline_returns_completed_without_candidate_when_no_model_matches(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()

        for _timeframe, raw_candles in multi_timeframe_candles.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

        service = AnalysisPipelineService(repository=repository)
        service.run_signal_detect_all = _raise_no_candidates  # type: ignore[method-assign]
        result = await service.analyze(
            AnalyzeCommand(
                symbol='BTCUSDT',
                timeframe='15m',
                trigger='manual',
                sync_history=False,
                history_limit=0,
                timeframes=None,
            )
        )

        latest_environment = await repository.get_latest_environment_snapshot('BTCUSDT')
        signals = await repository.list_signals('BTCUSDT')

        assert result.accepted is True
        assert result.pipeline_stage == 'completed_without_candidate'
        assert latest_environment is not None
        assert result.candidate is None
        assert result.score is None
        assert len(signals) == 0

    asyncio.run(scenario())


async def _raise_no_candidate(_symbol: str):
    raise ValueError('no supported model candidate found')


async def _raise_no_candidates(_symbol: str):
    raise ValueError('no supported model candidate found')


def test_pipeline_returns_history_sync_failure_without_raising(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    class FailingHistorySyncService(HistorySyncService):
        async def sync(self, symbols: list[str], timeframes: list[str], limit: int):
            raise RuntimeError('history sync failed for BTCUSDT:15m')

    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()

        for _timeframe, raw_candles in multi_timeframe_candles.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

        service = AnalysisPipelineService(
            repository=repository,
            history_sync_service=FailingHistorySyncService(repository, client=None),  # type: ignore[arg-type]
        )
        result = await service.analyze(
            AnalyzeCommand(
                symbol='BTCUSDT',
                timeframe='15m',
                trigger='manual_backfill',
                sync_history=True,
                history_limit=20,
                timeframes=['4h', '1h', '15m', '5m'],
            )
        )

        assert result.accepted is False
        assert result.pipeline_stage == 'history_sync_failed'
        assert result.history_sync == {
            'error': {
                'message': 'history sync failed for BTCUSDT:15m',
            }
        }

    asyncio.run(scenario())


def test_pipeline_returns_insufficient_market_data_when_candles_are_missing() -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        service = AnalysisPipelineService(repository=repository)
        result = await service.analyze(
            AnalyzeCommand(
                symbol='BTCUSDT',
                timeframe='15m',
                trigger='manual',
                sync_history=False,
                history_limit=0,
                timeframes=['4h', '1h', '15m', '5m'],
            )
        )

        assert result.accepted is False
        assert result.pipeline_stage == 'insufficient_market_data'
        assert result.history_sync == {
            'error': {
                'message': 'no market candles available for BTCUSDT:4h',
            }
        }

    asyncio.run(scenario())


def test_run_signal_score_uses_newest_signal_from_desc_order(monkeypatch) -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        service = AnalysisPipelineService(repository=repository)
        now = datetime(2026, 4, 14, 10, 45, 0)

        newest = SignalCandidate(
            signal_uuid='sig_newest',
            symbol='BTCUSDT',
            setup_type='trend_pullback',
            direction='long',
            environment_label='uptrend_strong',
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='pullback_in_uptrend',
            context_5m='trigger_pending',
            alignment_status='aligned',
            trigger_status='trigger_pending',
            invalidation_status='support_loss',
            entry_zone_low=Decimal('84000'),
            entry_zone_high=Decimal('84100'),
            stop_loss=Decimal('83800'),
            take_profit_1=Decimal('84600'),
            take_profit_2=Decimal('85000'),
            rr_estimate=Decimal('1.8'),
            confidence_level='high',
            position_hint='medium',
            push_decision=False,
            signal_status='created',
            risk_flags=['trend_intact'],
            do_reason='demo',
            created_at=now,
            updated_at=now,
        )
        oldest = SignalCandidate(
            signal_uuid='sig_oldest',
            symbol='BTCUSDT',
            setup_type='trend_pullback',
            direction='long',
            environment_label='uptrend_strong',
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='pullback_in_uptrend',
            context_5m='trigger_pending',
            alignment_status='aligned',
            trigger_status='trigger_pending',
            invalidation_status='support_loss',
            entry_zone_low=Decimal('83000'),
            entry_zone_high=Decimal('83100'),
            stop_loss=Decimal('82800'),
            take_profit_1=Decimal('83600'),
            take_profit_2=Decimal('84000'),
            rr_estimate=Decimal('1.7'),
            confidence_level='high',
            position_hint='medium',
            push_decision=False,
            signal_status='created',
            risk_flags=['trend_intact'],
            do_reason='demo',
            created_at=now,
            updated_at=now,
        )

        async def list_signals_desc(_symbol: str):
            return [newest, oldest]

        async def get_environment(_symbol: str):
            return EnvironmentSnapshot(
                symbol='BTCUSDT',
                snapshot_time=now,
                environment_label='uptrend_strong',
                environment_confidence=Decimal('80'),
                strategy_bias='long',
                trade_permission=True,
                no_trade_reason=None,
                context_4h='uptrend_strong',
                context_1h='uptrend_strong',
                context_15m='pullback_in_uptrend',
                context_5m='trigger_pending',
                alignment_status='aligned',
                alignment_confidence='high',
                risk_level='low',
            )

        async def get_indicator(_symbol: str, timeframe: str):
            return IndicatorSnapshot(
                symbol='BTCUSDT',
                timeframe=timeframe,
                snapshot_time=now,
                ema7=Decimal('1'),
                ema21=Decimal('1'),
                ema55=Decimal('1'),
                ema100=Decimal('1'),
                ema200=Decimal('1'),
                atr=Decimal('100'),
                volatility_score=Decimal('50'),
                trend_slope_score=Decimal('55'),
                volume_sma20=Decimal('1000'),
                relative_volume=Decimal('1.2'),
                volume_trend='flat',
            )

        async def get_structure(_symbol: str, timeframe: str):
            return StructureSnapshot(
                symbol='BTCUSDT',
                timeframe=timeframe,
                snapshot_time=now,
                structure_label='trend',
                recent_high=Decimal('85000'),
                recent_low=Decimal('83000'),
                breakout_status='none',
                fake_break_status='none',
                structure_health='healthy',
                support_zone_low=Decimal('83500'),
                support_zone_high=Decimal('84000'),
                resistance_zone_low=Decimal('84500'),
                resistance_zone_high=Decimal('85000'),
                distance_to_support=Decimal('100'),
                distance_to_resistance=Decimal('100'),
            )

        saved_signal_uuid: list[str] = []

        async def save_score(score: SignalScore):
            saved_signal_uuid.append(score.signal_uuid)

        def fake_score_trend_pullback_candidate(**kwargs):
            candidate = kwargs['candidate']
            return SignalScore(
                signal_uuid=candidate.signal_uuid,
                symbol='BTCUSDT',
                timeframe='15m',
                rule_score=Decimal('70'),
                llm_score=None,
                final_score=Decimal('70'),
                position_hint='medium',
                signal_status='scored',
                score_breakdown={},
            )

        monkeypatch.setattr(repository, 'list_signals', list_signals_desc)
        monkeypatch.setattr(repository, 'get_latest_environment_snapshot', get_environment)
        monkeypatch.setattr(repository, 'get_latest_indicator_snapshot', get_indicator)
        monkeypatch.setattr(repository, 'get_latest_structure_snapshot', get_structure)
        monkeypatch.setattr(repository, 'save_signal_score', save_score)
        monkeypatch.setattr(
            pipeline_module,
            'score_trend_pullback_candidate',
            fake_score_trend_pullback_candidate,
        )

        score = await service.run_signal_score('BTCUSDT')

        assert score.signal_uuid == 'sig_newest'
        assert saved_signal_uuid == ['sig_newest']

    asyncio.run(scenario())


def test_run_signal_score_can_target_an_explicit_candidate(monkeypatch) -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()
        service = AnalysisPipelineService(repository=repository)
        now = datetime(2026, 4, 14, 10, 45, 0)

        target_candidate = SignalCandidate(
            signal_uuid='sig_target',
            symbol='BTCUSDT',
            setup_type='trend_pullback',
            direction='long',
            environment_label='uptrend_strong',
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='pullback_in_uptrend',
            context_5m='trigger_confirmed',
            alignment_status='aligned',
            trigger_status='trigger_confirmed',
            invalidation_status='support_loss',
            entry_zone_low=Decimal('84000'),
            entry_zone_high=Decimal('84100'),
            stop_loss=Decimal('83800'),
            take_profit_1=Decimal('84600'),
            take_profit_2=Decimal('85000'),
            rr_estimate=Decimal('1.9'),
            confidence_level='high',
            position_hint='medium',
            push_decision=False,
            signal_status='created',
            risk_flags=['trend_intact'],
            do_reason='target',
            created_at=now,
            updated_at=now,
        )
        newer_candidate = SignalCandidate(
            signal_uuid='sig_newer',
            symbol='BTCUSDT',
            setup_type='trend_pullback',
            direction='long',
            environment_label='uptrend_strong',
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='pullback_in_uptrend',
            context_5m='trigger_pending',
            alignment_status='aligned',
            trigger_status='trigger_pending',
            invalidation_status='support_loss',
            entry_zone_low=Decimal('84200'),
            entry_zone_high=Decimal('84300'),
            stop_loss=Decimal('84000'),
            take_profit_1=Decimal('84800'),
            take_profit_2=Decimal('85200'),
            rr_estimate=Decimal('1.8'),
            confidence_level='high',
            position_hint='medium',
            push_decision=False,
            signal_status='created',
            risk_flags=['trend_intact'],
            do_reason='newer',
            created_at=now,
            updated_at=now,
        )
        await repository.create_signal_candidate(target_candidate)
        await repository.create_signal_candidate(newer_candidate)

        async def get_environment(_symbol: str):
            return EnvironmentSnapshot(
                symbol='BTCUSDT',
                snapshot_time=now,
                environment_label='uptrend_strong',
                environment_confidence=Decimal('80'),
                strategy_bias='long',
                trade_permission=True,
                no_trade_reason=None,
                context_4h='uptrend_strong',
                context_1h='uptrend_strong',
                context_15m='pullback_in_uptrend',
                context_5m='trigger_confirmed',
                alignment_status='aligned',
                alignment_confidence='high',
                risk_level='low',
            )

        async def get_indicator(_symbol: str, timeframe: str):
            return IndicatorSnapshot(
                symbol='BTCUSDT',
                timeframe=timeframe,
                snapshot_time=now,
                ema7=Decimal('1'),
                ema21=Decimal('1'),
                ema55=Decimal('1'),
                ema100=Decimal('1'),
                ema200=Decimal('1'),
                atr=Decimal('100'),
                volatility_score=Decimal('55'),
                trend_slope_score=Decimal('65'),
                volume_sma20=Decimal('1000'),
                relative_volume=Decimal('1.1'),
                volume_trend='flat',
            )

        async def get_structure(_symbol: str, timeframe: str):
            return StructureSnapshot(
                symbol='BTCUSDT',
                timeframe=timeframe,
                snapshot_time=now,
                structure_label='trend',
                recent_high=Decimal('85000'),
                recent_low=Decimal('83000'),
                breakout_status='none',
                fake_break_status='none',
                structure_health='healthy',
                support_zone_low=Decimal('83500'),
                support_zone_high=Decimal('84000'),
                resistance_zone_low=Decimal('84500'),
                resistance_zone_high=Decimal('85000'),
                distance_to_support=Decimal('100'),
                distance_to_resistance=Decimal('100'),
            )

        saved_signal_uuid: list[str] = []

        async def save_score(score: SignalScore):
            saved_signal_uuid.append(score.signal_uuid)

        def fake_score_trend_pullback_candidate(**kwargs):
            candidate = kwargs['candidate']
            return SignalScore(
                signal_uuid=candidate.signal_uuid,
                symbol='BTCUSDT',
                timeframe='15m',
                rule_score=Decimal('77'),
                llm_score=None,
                final_score=Decimal('77'),
                position_hint='medium',
                signal_status='scored',
                score_breakdown={},
            )

        monkeypatch.setattr(repository, 'get_latest_environment_snapshot', get_environment)
        monkeypatch.setattr(repository, 'get_latest_indicator_snapshot', get_indicator)
        monkeypatch.setattr(repository, 'get_latest_structure_snapshot', get_structure)
        monkeypatch.setattr(repository, 'save_signal_score', save_score)
        monkeypatch.setattr(
            pipeline_module,
            'score_trend_pullback_candidate',
            fake_score_trend_pullback_candidate,
        )

        score = await service.run_signal_score('BTCUSDT', candidate=target_candidate)

        assert score.signal_uuid == 'sig_target'
        assert saved_signal_uuid == ['sig_target']

    asyncio.run(scenario())


def test_analyze_persists_multiple_candidates_and_returns_highest_scored_primary(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
    monkeypatch,
) -> None:
    async def scenario() -> None:
        repository = InMemoryAnalysisRepository()

        for _timeframe, raw_candles in multi_timeframe_candles.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

        service = AnalysisPipelineService(repository=repository)
        now = datetime(2026, 4, 14, 10, 45, 0)
        primary_candidate = SignalCandidate(
            signal_uuid='sig_primary',
            symbol='BTCUSDT',
            setup_type='trend_pullback',
            direction='long',
            environment_label='uptrend_strong',
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='pullback_in_uptrend',
            context_5m='trigger_confirmed',
            alignment_status='aligned',
            trigger_status='trigger_confirmed',
            invalidation_status='support_loss',
            entry_zone_low=Decimal('84000'),
            entry_zone_high=Decimal('84100'),
            stop_loss=Decimal('83800'),
            take_profit_1=Decimal('84600'),
            take_profit_2=Decimal('85000'),
            rr_estimate=Decimal('1.9'),
            confidence_level='high',
            position_hint='medium',
            push_decision=False,
            signal_status='created',
            risk_flags=['trend_intact'],
            do_reason='primary',
            created_at=now,
            updated_at=now,
        )
        secondary_candidate = SignalCandidate(
            signal_uuid='sig_secondary',
            symbol='BTCUSDT',
            setup_type='breakout_confirm',
            direction='long',
            environment_label='uptrend_strong',
            context_4h='uptrend_strong',
            context_1h='uptrend_strong',
            context_15m='breakout_confirmed',
            context_5m='trigger_confirmed',
            alignment_status='aligned',
            trigger_status='trigger_confirmed',
            invalidation_status='breakout_failed',
            entry_zone_low=Decimal('84120'),
            entry_zone_high=Decimal('84220'),
            stop_loss=Decimal('83980'),
            take_profit_1=Decimal('84880'),
            take_profit_2=Decimal('85320'),
            rr_estimate=Decimal('2.1'),
            confidence_level='high',
            position_hint='medium',
            push_decision=False,
            signal_status='created',
            risk_flags=['breakout_live'],
            do_reason='secondary',
            created_at=now,
            updated_at=now,
        )

        def fake_detect_candidates(**_kwargs):
            return [primary_candidate, secondary_candidate]

        async def fake_score(symbol: str, candidate: SignalCandidate):
            score = SignalScore(
                signal_uuid=candidate.signal_uuid,
                symbol=symbol,
                timeframe='15m',
                rule_score=Decimal('74' if candidate.signal_uuid == 'sig_primary' else '86'),
                llm_score=None,
                final_score=Decimal('74' if candidate.signal_uuid == 'sig_primary' else '86'),
                position_hint='medium',
                signal_status='scored',
                score_breakdown={},
            )
            await repository.save_signal_score(score)
            return score

        monkeypatch.setattr(service, '_detect_candidates', fake_detect_candidates, raising=False)
        monkeypatch.setattr(service, 'run_signal_score', fake_score)

        result = await service.analyze(
            AnalyzeCommand(
                symbol='BTCUSDT',
                timeframe='15m',
                trigger='manual',
                sync_history=False,
                history_limit=0,
                timeframes=None,
            )
        )

        signals = await repository.list_signals('BTCUSDT')

        assert result.accepted is True
        assert result.pipeline_stage == 'completed'
        assert len(signals) == 2
        assert {signal.signal_uuid for signal in signals} == {'sig_primary', 'sig_secondary'}
        assert result.candidate is not None
        assert result.score is not None
        assert result.candidate.signal_uuid == 'sig_secondary'
        assert result.score.signal_uuid == 'sig_secondary'

    asyncio.run(scenario())
