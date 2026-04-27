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

    if indicator_snapshot.volatility_score <= Decimal('18'):
        next_flags.append('volatility_too_low')
    elif indicator_snapshot.volatility_score >= Decimal('82'):
        next_flags.append('volatility_too_high')

    return next_flags


def detect_fake_break_reversal_candidate(
    symbol: str,
    candles_by_timeframe: dict[str, list[Candle]],
    indicator_snapshots: dict[str, IndicatorSnapshot],
    structure_snapshots: dict[str, StructureSnapshot],
    environment_snapshot: EnvironmentSnapshot,
) -> SignalCandidate:
    # --- Hard gates ---
    if not environment_snapshot.trade_permission:
        raise ValueError(environment_snapshot.no_trade_reason or 'trade not permitted')

    latest_15m = sorted(candles_by_timeframe['15m'], key=lambda candle: candle.candle_time)[-1]
    structure_15m = structure_snapshots['15m']
    structure_1h = structure_snapshots['1h']
    atr_15m = indicator_snapshots['15m'].atr
    trigger_confirmed = indicator_snapshots['5m'].trend_slope_score >= Decimal('50')

    # --- Soft scoring ---
    quality_score = Decimal('0')
    risk_flags: list[str] = []

    # 1h structure health (soft)
    if structure_1h.structure_health == 'healthy':
        quality_score += Decimal('15')
    else:
        quality_score += Decimal('5')
        risk_flags.append('1h_structure_warning')

    if environment_snapshot.strategy_bias == 'long':
        # Fake breakdown must be present (hard — defines the model)
        if structure_15m.fake_break_status != 'fake_breakdown':
            raise ValueError('15m fake breakdown is not present')

        if latest_15m.close <= structure_15m.support_zone_high:
            raise ValueError('price has not reclaimed the support zone yet')

        entry_zone_low = structure_15m.support_zone_high - (atr_15m * Decimal('0.15'))
        entry_zone_high = structure_15m.support_zone_high + (atr_15m * Decimal('0.30'))
        stop_loss = latest_15m.low - (atr_15m * Decimal('0.25'))
        take_profit_1 = (
            structure_15m.support_zone_high + structure_15m.resistance_zone_low
        ) / Decimal('2')
        take_profit_2 = structure_15m.resistance_zone_high
        direction = 'long'
        invalidation_status = 'fake_break_failed'
        risk_flags.extend(['fake_break_reclaimed', 'support_recovery'])
        do_reason = '15m false breakdown reclaimed support and 5m momentum recovered.'
    elif environment_snapshot.strategy_bias == 'short':
        if structure_15m.fake_break_status != 'fake_breakout':
            raise ValueError('15m fake breakout is not present')

        if latest_15m.close >= structure_15m.resistance_zone_low:
            raise ValueError('price has not rejected back below resistance yet')

        entry_zone_low = structure_15m.resistance_zone_low - (atr_15m * Decimal('0.30'))
        entry_zone_high = structure_15m.resistance_zone_low + (atr_15m * Decimal('0.15'))
        stop_loss = latest_15m.high + (atr_15m * Decimal('0.25'))
        take_profit_1 = (
            structure_15m.resistance_zone_low + structure_15m.support_zone_high
        ) / Decimal('2')
        take_profit_2 = structure_15m.support_zone_low
        direction = 'short'
        invalidation_status = 'fake_break_failed'
        risk_flags.extend(['fake_break_rejected', 'resistance_recovery'])
        do_reason = '15m false breakout failed above resistance and 5m momentum turned weaker.'
    else:
        raise ValueError('fake_break_reversal requires an aligned higher-timeframe bias')

    # 5m trigger confirmation (soft — no longer a hard gate)
    if trigger_confirmed:
        quality_score += Decimal('18')
    else:
        quality_score += Decimal('5')
        risk_flags.append('5m_trigger_pending')

    # Alignment confidence (soft)
    alignment_confidence = getattr(environment_snapshot, 'alignment_confidence', 'high')
    if alignment_confidence == 'high':
        quality_score += Decimal('15')
    elif alignment_confidence == 'medium':
        quality_score += Decimal('8')
    else:
        quality_score += Decimal('3')
        risk_flags.append('weak_alignment')

    entry_mid = (entry_zone_low + entry_zone_high) / Decimal('2')
    reward = (
        take_profit_1 - entry_mid if direction == 'long' else entry_mid - take_profit_1
    )
    risk = (
        entry_mid - stop_loss if direction == 'long' else stop_loss - entry_mid
    )
    rr_estimate = reward / max(risk, Decimal('1'))

    # RR quality (soft)
    if rr_estimate >= Decimal('2'):
        quality_score += Decimal('12')
    elif rr_estimate >= Decimal('1.5'):
        quality_score += Decimal('8')
    else:
        quality_score += Decimal('3')
        risk_flags.append('low_rr')

    # Volume: fake breaks are more reliable on low volume
    rv = indicator_snapshots['15m'].relative_volume
    if rv < Decimal('0.8'):
        quality_score += Decimal('10')
    elif rv < Decimal('1.2'):
        quality_score += Decimal('5')
    else:
        quality_score += Decimal('2')

    # Minimum quality gate
    if quality_score < Decimal('25'):
        raise ValueError(f'fake_break_reversal quality too low ({quality_score})')

    risk_flags = _append_volatility_risk_flags(risk_flags, indicator_snapshots['15m'])

    return SignalCandidate(
        signal_uuid=f'sig_{uuid4().hex[:16]}',
        symbol=symbol,
        setup_type='fake_break_reversal',
        direction=direction,
        environment_label=environment_snapshot.environment_label,
        context_4h=environment_snapshot.context_4h,
        context_1h=environment_snapshot.context_1h,
        context_15m=environment_snapshot.context_15m,
        context_5m=environment_snapshot.context_5m,
        alignment_status=environment_snapshot.alignment_status,
        trigger_status='trigger_confirmed' if trigger_confirmed else 'trigger_pending',
        invalidation_status=invalidation_status,
        entry_zone_low=entry_zone_low.quantize(Decimal('0.0001')),
        entry_zone_high=entry_zone_high.quantize(Decimal('0.0001')),
        stop_loss=stop_loss.quantize(Decimal('0.0001')),
        take_profit_1=take_profit_1.quantize(Decimal('0.0001')),
        take_profit_2=take_profit_2.quantize(Decimal('0.0001')),
        rr_estimate=rr_estimate.quantize(Decimal('0.0001')),
        confidence_level='high' if quality_score >= Decimal('55') else 'medium',
        position_hint='medium' if rr_estimate >= Decimal('1.8') else 'light',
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
