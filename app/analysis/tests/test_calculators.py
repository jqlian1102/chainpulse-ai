from decimal import Decimal

from src.calculators.breakout_confirm import detect_breakout_confirm_candidate
from src.calculators.environment import build_environment_snapshot
from src.calculators.fake_break_reversal import detect_fake_break_reversal_candidate
from src.calculators.indicators import calculate_indicator_snapshot
from src.calculators.scoring import (
    score_breakout_confirm_candidate,
    score_fake_break_reversal_candidate,
    score_trend_pullback_candidate,
)
from src.calculators.structure import calculate_structure_snapshot
from src.calculators.trend_pullback import detect_trend_pullback_candidate
from src.models import Candle


def test_indicator_calculator_returns_ema_and_atr(uptrend_candles: list[dict[str, object]]) -> None:
    candles = [Candle(**item) for item in uptrend_candles]

    snapshot = calculate_indicator_snapshot(symbol='BTCUSDT', timeframe='15m', candles=candles)

    assert snapshot.symbol == 'BTCUSDT'
    assert snapshot.timeframe == '15m'
    assert snapshot.ema7 > snapshot.ema21 > snapshot.ema55
    assert snapshot.atr > 0
    assert snapshot.trend_slope_score > 50


def test_structure_calculator_builds_support_and_resistance(
    uptrend_candles: list[dict[str, object]],
) -> None:
    candles = [Candle(**item) for item in uptrend_candles]
    indicators = calculate_indicator_snapshot(symbol='BTCUSDT', timeframe='15m', candles=candles)

    snapshot = calculate_structure_snapshot(
      symbol='BTCUSDT',
      timeframe='15m',
      candles=candles,
      indicator_snapshot=indicators,
    )

    assert snapshot.structure_label in {'uptrend_strong', 'pullback_in_uptrend'}
    assert snapshot.support_zone_low < snapshot.support_zone_high
    assert snapshot.resistance_zone_low < snapshot.resistance_zone_high


def test_environment_detection_marks_aligned_uptrend(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    indicators = {}
    structures = {}
    for timeframe, raw_candles in multi_timeframe_candles.items():
        candles = [Candle(**item) for item in raw_candles]
        indicators[timeframe] = calculate_indicator_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
        )
        structures[timeframe] = calculate_structure_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
            indicator_snapshot=indicators[timeframe],
        )

    environment = build_environment_snapshot(
        symbol='BTCUSDT',
        indicator_snapshots=indicators,
        structure_snapshots=structures,
    )

    assert environment.trade_permission is True
    assert environment.environment_label in {'uptrend_strong', 'uptrend_weak'}
    assert environment.strategy_bias == 'long'
    assert environment.alignment_status in {'fully_aligned', 'mostly_aligned'}


def test_trend_pullback_candidate_scores_above_threshold(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    indicators = {}
    structures = {}
    candles_by_timeframe = {}
    for timeframe, raw_candles in multi_timeframe_candles.items():
        candles = [Candle(**item) for item in raw_candles]
        candles_by_timeframe[timeframe] = candles
        indicators[timeframe] = calculate_indicator_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
        )
        structures[timeframe] = calculate_structure_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
            indicator_snapshot=indicators[timeframe],
        )

    environment = build_environment_snapshot(
        symbol='BTCUSDT',
        indicator_snapshots=indicators,
        structure_snapshots=structures,
    )
    candidate = detect_trend_pullback_candidate(
        symbol='BTCUSDT',
        candles_by_timeframe=candles_by_timeframe,
        indicator_snapshots=indicators,
        structure_snapshots=structures,
        environment_snapshot=environment,
    )
    score = score_trend_pullback_candidate(
        candidate=candidate,
        environment_snapshot=environment,
        structure_snapshots=structures,
        indicator_snapshots=indicators,
    )

    assert candidate.setup_type == 'trend_pullback'
    assert candidate.direction == 'long'
    assert score.rule_score >= 65
    assert score.final_score == score.rule_score
    assert score.score_breakdown['environment'] >= 12


def test_breakout_confirm_candidate_scores_with_breakout_dimensions(
    breakout_multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    indicators = {}
    structures = {}
    candles_by_timeframe = {}
    for timeframe, raw_candles in breakout_multi_timeframe_candles.items():
        candles = [Candle(**item) for item in raw_candles]
        candles_by_timeframe[timeframe] = candles
        indicators[timeframe] = calculate_indicator_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
        )
        structures[timeframe] = calculate_structure_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
            indicator_snapshot=indicators[timeframe],
        )

    environment = build_environment_snapshot(
        symbol='BTCUSDT',
        indicator_snapshots=indicators,
        structure_snapshots=structures,
    )
    candidate = detect_breakout_confirm_candidate(
        symbol='BTCUSDT',
        candles_by_timeframe=candles_by_timeframe,
        indicator_snapshots=indicators,
        structure_snapshots=structures,
        environment_snapshot=environment,
    )
    score = score_breakout_confirm_candidate(
        candidate=candidate,
        environment_snapshot=environment,
        structure_snapshots=structures,
        indicator_snapshots=indicators,
    )

    assert candidate.setup_type == 'breakout_confirm'
    assert candidate.direction == 'long'
    assert score.rule_score >= 65
    assert set(score.score_breakdown.keys()) == {
        'environment',
        'structure',
        'breakout_quality',
        'confirmation',
        'risk_adjust',
        'volume',
    }


def test_breakout_confirm_adds_low_volatility_risk_flag(
    breakout_multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    indicators = {}
    structures = {}
    candles_by_timeframe = {}
    for timeframe, raw_candles in breakout_multi_timeframe_candles.items():
        candles = [Candle(**item) for item in raw_candles]
        candles_by_timeframe[timeframe] = candles
        indicators[timeframe] = calculate_indicator_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
        )
        structures[timeframe] = calculate_structure_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
            indicator_snapshot=indicators[timeframe],
        )

    indicators['15m'].volatility_score = Decimal('15')
    environment = build_environment_snapshot(
        symbol='BTCUSDT',
        indicator_snapshots=indicators,
        structure_snapshots=structures,
    )
    candidate = detect_breakout_confirm_candidate(
        symbol='BTCUSDT',
        candles_by_timeframe=candles_by_timeframe,
        indicator_snapshots=indicators,
        structure_snapshots=structures,
        environment_snapshot=environment,
    )

    assert 'volatility_too_low' in candidate.risk_flags


def test_fake_break_reversal_candidate_scores_with_reversal_dimensions(
    fake_break_multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    indicators = {}
    structures = {}
    candles_by_timeframe = {}
    for timeframe, raw_candles in fake_break_multi_timeframe_candles.items():
        candles = [Candle(**item) for item in raw_candles]
        candles_by_timeframe[timeframe] = candles
        indicators[timeframe] = calculate_indicator_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
        )
        structures[timeframe] = calculate_structure_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
            indicator_snapshot=indicators[timeframe],
        )

    environment = build_environment_snapshot(
        symbol='BTCUSDT',
        indicator_snapshots=indicators,
        structure_snapshots=structures,
    )
    candidate = detect_fake_break_reversal_candidate(
        symbol='BTCUSDT',
        candles_by_timeframe=candles_by_timeframe,
        indicator_snapshots=indicators,
        structure_snapshots=structures,
        environment_snapshot=environment,
    )
    score = score_fake_break_reversal_candidate(
        candidate=candidate,
        environment_snapshot=environment,
        structure_snapshots=structures,
        indicator_snapshots=indicators,
    )

    assert candidate.setup_type == 'fake_break_reversal'
    assert candidate.direction == 'long'
    assert score.rule_score >= 65
    assert set(score.score_breakdown.keys()) == {
        'location',
        'fake_break_quality',
        'trigger_confirmation',
        'environment_match',
        'risk_adjust',
        'structure',
        'volume',
    }


def test_scoring_forces_light_position_when_risk_flags_are_high(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    indicators = {}
    structures = {}
    candles_by_timeframe = {}
    for timeframe, raw_candles in multi_timeframe_candles.items():
        candles = [Candle(**item) for item in raw_candles]
        candles_by_timeframe[timeframe] = candles
        indicators[timeframe] = calculate_indicator_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
        )
        structures[timeframe] = calculate_structure_snapshot(
            symbol='BTCUSDT',
            timeframe=timeframe,
            candles=candles,
            indicator_snapshot=indicators[timeframe],
        )

    environment = build_environment_snapshot(
        symbol='BTCUSDT',
        indicator_snapshots=indicators,
        structure_snapshots=structures,
    )
    candidate = detect_trend_pullback_candidate(
        symbol='BTCUSDT',
        candles_by_timeframe=candles_by_timeframe,
        indicator_snapshots=indicators,
        structure_snapshots=structures,
        environment_snapshot=environment,
    )
    candidate.risk_flags = [
        'trend_intact',
        'support_retest',
        'resistance_nearby',
    ]
    score = score_trend_pullback_candidate(
        candidate=candidate,
        environment_snapshot=environment,
        structure_snapshots=structures,
        indicator_snapshots=indicators,
    )

    assert score.position_hint == 'light'
