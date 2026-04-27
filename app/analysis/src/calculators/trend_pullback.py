from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

from src.models import (
    Candle,
    EnvironmentSnapshot,
    IndicatorSnapshot,
    SignalCandidate,
    StructureSnapshot,
)


def _append_volatility_risk_flags(
    risk_flags: list[str],
    indicator_snapshot: IndicatorSnapshot,
) -> list[str]:
    next_flags = list(risk_flags)

    if indicator_snapshot.volatility_score <= Decimal('20'):
        next_flags.append('volatility_too_low')
    elif indicator_snapshot.volatility_score >= Decimal('80'):
        next_flags.append('volatility_too_high')

    return next_flags


def detect_trend_pullback_candidate(
    symbol: str,
    candles_by_timeframe: dict[str, list[Candle]],
    indicator_snapshots: dict[str, IndicatorSnapshot],
    structure_snapshots: dict[str, StructureSnapshot],
    environment_snapshot: EnvironmentSnapshot,
) -> SignalCandidate:
    # --- Hard gates: only reject when the setup fundamentally cannot exist ---
    if not environment_snapshot.trade_permission:
        raise ValueError(environment_snapshot.no_trade_reason or 'trade not permitted')

    bias = environment_snapshot.strategy_bias
    if bias not in ('long', 'short'):
        raise ValueError('trend_pullback requires a directional bias (long or short)')

    latest_15m = sorted(candles_by_timeframe['15m'], key=lambda candle: candle.candle_time)[-1]
    structure_15m = structure_snapshots['15m']
    structure_1h = structure_snapshots['1h']
    atr_15m = indicator_snapshots['15m'].atr

    # --- Soft scoring: accumulate quality score instead of rejecting ---
    quality_score = Decimal('0')
    risk_flags: list[str] = []

    # 1h structure health (soft)
    if structure_1h.structure_health == 'healthy':
        quality_score += Decimal('20')
    else:
        quality_score += Decimal('5')
        risk_flags.append('1h_structure_warning')

    if bias == 'long':
        # Breakout already confirmed → this model is less appropriate
        if structure_15m.breakout_status == 'breakout_confirmed':
            raise ValueError('15m structure is already in breakout continuation mode')

        # Fake break reclaim → delegate to fake_break_reversal
        if (
            structure_15m.fake_break_status == 'fake_breakdown'
            and latest_15m.low < structure_15m.support_zone_low
            and latest_15m.close > structure_15m.support_zone_high
        ):
            raise ValueError('15m reclaim matches fake_break_reversal more than a normal pullback')

        # Distance to support (soft scoring)
        support_retest_distance = structure_15m.distance_to_support
        if support_retest_distance <= atr_15m * Decimal('1.5'):
            quality_score += Decimal('25')
        elif support_retest_distance <= atr_15m * Decimal('3.25'):
            quality_score += Decimal('15')
        elif support_retest_distance <= atr_15m * Decimal('5'):
            quality_score += Decimal('5')
            risk_flags.append('extended_from_support')
        else:
            raise ValueError('15m price is too extended from support for a pullback entry')

        entry_zone_low = structure_15m.support_zone_low
        entry_zone_high = structure_15m.support_zone_high + (atr_15m * Decimal('0.10'))
        stop_loss = structure_15m.support_zone_low - (atr_15m * Decimal('0.75'))
        entry_mid = (entry_zone_low + entry_zone_high) / Decimal('2')
        take_profit_1 = entry_mid + (atr_15m * Decimal('3'))
        take_profit_2 = entry_mid + (atr_15m * Decimal('6'))
        rr_estimate = (take_profit_1 - entry_mid) / max(entry_mid - stop_loss, Decimal('1'))
        direction = 'long'
        invalidation_status = 'support_loss'
        risk_flags.extend(['trend_intact', 'support_retest'])
        do_reason = 'Aligned uptrend with a structured pullback into support.'
    else:
        if structure_15m.breakout_status == 'breakdown_confirmed':
            raise ValueError('15m structure is already in breakdown continuation mode')

        if (
            structure_15m.fake_break_status == 'fake_breakout'
            and latest_15m.high > structure_15m.resistance_zone_high
            and latest_15m.close < structure_15m.resistance_zone_low
        ):
            raise ValueError('15m rejection matches fake_break_reversal more than a normal pullback')

        resistance_retest_distance = structure_15m.distance_to_resistance
        if resistance_retest_distance <= atr_15m * Decimal('1.5'):
            quality_score += Decimal('25')
        elif resistance_retest_distance <= atr_15m * Decimal('3.25'):
            quality_score += Decimal('15')
        elif resistance_retest_distance <= atr_15m * Decimal('5'):
            quality_score += Decimal('5')
            risk_flags.append('extended_from_resistance')
        else:
            raise ValueError('15m price is too extended from resistance for a pullback entry')

        entry_zone_low = structure_15m.resistance_zone_low - (atr_15m * Decimal('0.10'))
        entry_zone_high = structure_15m.resistance_zone_high
        stop_loss = structure_15m.resistance_zone_high + (atr_15m * Decimal('0.75'))
        entry_mid = (entry_zone_low + entry_zone_high) / Decimal('2')
        take_profit_1 = entry_mid - (atr_15m * Decimal('3'))
        take_profit_2 = entry_mid - (atr_15m * Decimal('6'))
        rr_estimate = (entry_mid - take_profit_1) / max(stop_loss - entry_mid, Decimal('1'))
        direction = 'short'
        invalidation_status = 'resistance_loss'
        risk_flags.extend(['trend_intact', 'resistance_retest'])
        do_reason = 'Aligned downtrend with a structured pullback into resistance.'

    # Alignment confidence (soft)
    alignment_confidence = getattr(environment_snapshot, 'alignment_confidence', 'high')
    if alignment_confidence == 'high':
        quality_score += Decimal('20')
    elif alignment_confidence == 'medium':
        quality_score += Decimal('12')
    else:
        quality_score += Decimal('5')
        risk_flags.append('weak_alignment')

    # RR quality (soft)
    if rr_estimate >= Decimal('2'):
        quality_score += Decimal('15')
    elif rr_estimate >= Decimal('1.5'):
        quality_score += Decimal('10')
    else:
        quality_score += Decimal('3')
        risk_flags.append('low_rr')

    # Volume confirmation (soft)
    if indicator_snapshots['15m'].volume_trend == 'decreasing':
        quality_score += Decimal('10')
    elif indicator_snapshots['15m'].volume_trend == 'flat':
        quality_score += Decimal('5')

    # Minimum quality gate
    if quality_score < Decimal('30'):
        raise ValueError(f'trend_pullback quality too low ({quality_score})')

    risk_flags = _append_volatility_risk_flags(risk_flags, indicator_snapshots['15m'])

    return SignalCandidate(
        signal_uuid=f'sig_{uuid4().hex[:16]}',
        symbol=symbol,
        setup_type='trend_pullback',
        direction=direction,
        environment_label=environment_snapshot.environment_label,
        context_4h=environment_snapshot.context_4h,
        context_1h=environment_snapshot.context_1h,
        context_15m=environment_snapshot.context_15m,
        context_5m=environment_snapshot.context_5m,
        alignment_status=environment_snapshot.alignment_status,
        trigger_status=environment_snapshot.context_5m,
        invalidation_status=invalidation_status,
        entry_zone_low=entry_zone_low.quantize(Decimal('0.0001')),
        entry_zone_high=entry_zone_high.quantize(Decimal('0.0001')),
        stop_loss=stop_loss.quantize(Decimal('0.0001')),
        take_profit_1=take_profit_1.quantize(Decimal('0.0001')),
        take_profit_2=take_profit_2.quantize(Decimal('0.0001')),
        rr_estimate=rr_estimate.quantize(Decimal('0.0001')),
        confidence_level='high' if quality_score >= Decimal('65') else 'medium',
        position_hint='medium' if quality_score >= Decimal('55') else 'light',
        push_decision=False,
        signal_status='created',
        risk_flags=risk_flags,
        score_breakdown={},
        do_reason=do_reason,
        no_trade_reason=None,
        expires_at=latest_15m.candle_time + timedelta(hours=4),
        created_at=latest_15m.candle_time,
        updated_at=latest_15m.candle_time,
    )
