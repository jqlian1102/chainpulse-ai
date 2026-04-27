from __future__ import annotations

from decimal import Decimal

from src.models import EnvironmentSnapshot, IndicatorSnapshot, StructureSnapshot


def build_environment_snapshot(
    symbol: str,
    indicator_snapshots: dict[str, IndicatorSnapshot],
    structure_snapshots: dict[str, StructureSnapshot],
) -> EnvironmentSnapshot:
    context_4h = _context_for_timeframe(indicator_snapshots['4h'], structure_snapshots['4h'])
    context_1h = _context_for_timeframe(indicator_snapshots['1h'], structure_snapshots['1h'])
    context_15m = _context_for_timeframe(indicator_snapshots['15m'], structure_snapshots['15m'])
    context_5m = _trigger_context(indicator_snapshots['5m'])

    bias_4h = _direction_bias(context_4h)
    bias_1h = _direction_bias(context_1h)
    bias_15m = _direction_bias(context_15m)

    aligned_up = bias_4h == 'long' and bias_1h == 'long'
    aligned_down = bias_4h == 'short' and bias_1h == 'short'
    conflicted = (bias_4h == 'long' and bias_1h == 'short') or (bias_4h == 'short' and bias_1h == 'long')

    if aligned_up:
        # Strong alignment: 4h + 1h both trending up
        environment_label = 'uptrend_strong' if context_15m.startswith('pullback_in_uptrend') else 'uptrend_weak'
        strategy_bias = 'long'
        alignment_status = 'fully_aligned' if context_5m == 'trigger_confirmed' else 'mostly_aligned'
        alignment_confidence = 'high'
        trade_permission = True
        no_trade_reason = None
    elif aligned_down:
        # Strong alignment: 4h + 1h both trending down
        environment_label = 'downtrend_strong' if context_15m.startswith('pullback_in_downtrend') else 'downtrend_weak'
        strategy_bias = 'short'
        alignment_status = 'fully_aligned' if context_5m == 'trigger_confirmed' else 'mostly_aligned'
        alignment_confidence = 'high'
        trade_permission = True
        no_trade_reason = None
    elif conflicted:
        # Hard conflict: 4h and 1h trend in opposite directions
        environment_label = 'conflict_zone'
        strategy_bias = 'neutral'
        alignment_status = 'strongly_conflicted'
        alignment_confidence = 'none'
        trade_permission = False
        no_trade_reason = 'Higher timeframes trend in opposite directions.'
    elif bias_1h in ('long', 'short') and bias_4h == 'neutral':
        # Medium alignment: 1h has clear trend, 4h is ranging/neutral
        strategy_bias = bias_1h
        if strategy_bias == 'long':
            environment_label = 'uptrend_emerging' if context_15m.startswith('pullback_in_uptrend') else 'uptrend_weak'
        else:
            environment_label = 'downtrend_emerging' if context_15m.startswith('pullback_in_downtrend') else 'downtrend_weak'
        alignment_status = 'partially_aligned'
        alignment_confidence = 'medium'
        trade_permission = True
        no_trade_reason = None
    elif bias_1h == 'neutral' and bias_15m in ('long', 'short'):
        # Weak alignment: 1h is ranging but 15m has structure
        strategy_bias = bias_15m
        environment_label = 'range_with_bias'
        alignment_status = 'weakly_aligned'
        alignment_confidence = 'low'
        trade_permission = True
        no_trade_reason = None
    else:
        # No clear direction at any timeframe
        environment_label = 'range_neutral'
        strategy_bias = 'neutral'
        alignment_status = 'no_alignment'
        alignment_confidence = 'none'
        trade_permission = False
        no_trade_reason = 'No directional bias detected across timeframes.'

    confidence = {
        'high': Decimal('85.0'),
        'medium': Decimal('65.0'),
        'low': Decimal('48.0'),
        'none': Decimal('25.0'),
    }[alignment_confidence]
    risk_level = (
        'low' if alignment_confidence == 'high' and indicator_snapshots['15m'].volatility_score < Decimal('80')
        else 'high' if alignment_confidence == 'low'
        else 'medium'
    )
    snapshot_time = max(snapshot.snapshot_time for snapshot in indicator_snapshots.values())

    return EnvironmentSnapshot(
        symbol=symbol,
        snapshot_time=snapshot_time,
        environment_label=environment_label,
        environment_confidence=confidence,
        strategy_bias=strategy_bias,
        trade_permission=trade_permission,
        no_trade_reason=no_trade_reason,
        context_4h=context_4h,
        context_1h=context_1h,
        context_15m=context_15m,
        context_5m=context_5m,
        alignment_status=alignment_status,
        alignment_confidence=alignment_confidence,
        risk_level=risk_level,
    )


def _direction_bias(context: str) -> str:
    if context.startswith('uptrend') or context == 'pullback_in_uptrend':
        return 'long'
    if context.startswith('downtrend') or context == 'pullback_in_downtrend':
        return 'short'
    return 'neutral'


def _context_for_timeframe(
    indicators: IndicatorSnapshot,
    structure: StructureSnapshot,
) -> str:
    if indicators.ema21 > indicators.ema55 > indicators.ema100:
        return (
            'pullback_in_uptrend'
            if structure.structure_label == 'pullback_in_uptrend'
            else 'uptrend_strong'
        )
    if indicators.ema21 < indicators.ema55 < indicators.ema100:
        return 'pullback_in_downtrend'
    return 'range_balanced'


def _trigger_context(indicators: IndicatorSnapshot) -> str:
    return 'trigger_confirmed' if indicators.trend_slope_score >= Decimal('55') else 'trigger_pending'
