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
    elif indicator_snapshot.volatility_score >= Decimal('85'):
        next_flags.append('volatility_too_high')

    return next_flags


def detect_breakout_confirm_candidate(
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
        raise ValueError('breakout_confirm requires a directional bias (long or short)')

    structure_15m = structure_snapshots['15m']
    structure_1h = structure_snapshots['1h']
    latest_15m = sorted(candles_by_timeframe['15m'], key=lambda candle: candle.candle_time)[-1]
    atr_15m = indicator_snapshots['15m'].atr

    # --- Soft scoring ---
    quality_score = Decimal('0')
    risk_flags: list[str] = []

    # 1h structure health (soft)
    if structure_1h.structure_health == 'healthy':
        quality_score += Decimal('18')
    else:
        quality_score += Decimal('5')
        risk_flags.append('1h_structure_warning')

    if bias == 'long':
        # Breakout must be confirmed (hard — defines the model)
        if structure_15m.breakout_status != 'breakout_confirmed':
            raise ValueError('15m structure has not confirmed a breakout')

        breakout_margin = latest_15m.close - structure_15m.resistance_zone_low
        if breakout_margin <= Decimal('0'):
            raise ValueError('breakout move has not held above the resistance zone')

        range_height = max(
            structure_15m.recent_high - structure_15m.recent_low,
            atr_15m * Decimal('1.5'),
        )
        entry_zone_low = structure_15m.resistance_zone_low
        entry_zone_high = structure_15m.resistance_zone_high + (atr_15m * Decimal('0.20'))
        stop_loss = structure_15m.resistance_zone_low - (atr_15m * Decimal('0.90'))
        entry_mid = (entry_zone_low + entry_zone_high) / Decimal('2')
        take_profit_1 = entry_mid + range_height
        take_profit_2 = entry_mid + (range_height * Decimal('2'))
        rr_estimate = (take_profit_1 - entry_mid) / max(entry_mid - stop_loss, Decimal('1'))
        direction = 'long'
        invalidation_status = 'breakout_failed'
        risk_flags.append('breakout_live')
        do_reason = '15m breakout confirmed above range resistance with higher-timeframe support.'
    else:
        if structure_15m.breakout_status != 'breakdown_confirmed':
            raise ValueError('15m structure has not confirmed a breakdown')

        breakdown_margin = structure_15m.support_zone_high - latest_15m.close
        if breakdown_margin <= Decimal('0'):
            raise ValueError('breakdown move has not held below the support zone')

        range_height = max(
            structure_15m.recent_high - structure_15m.recent_low,
            atr_15m * Decimal('1.5'),
        )
        entry_zone_low = structure_15m.support_zone_low - (atr_15m * Decimal('0.20'))
        entry_zone_high = structure_15m.support_zone_high
        stop_loss = structure_15m.support_zone_high + (atr_15m * Decimal('0.90'))
        entry_mid = (entry_zone_low + entry_zone_high) / Decimal('2')
        take_profit_1 = entry_mid - range_height
        take_profit_2 = entry_mid - (range_height * Decimal('2'))
        rr_estimate = (entry_mid - take_profit_1) / max(stop_loss - entry_mid, Decimal('1'))
        direction = 'short'
        invalidation_status = 'breakdown_failed'
        risk_flags.append('breakdown_live')
        do_reason = '15m breakdown confirmed below range support with higher-timeframe alignment.'

    # 5m trigger (soft)
    if environment_snapshot.context_5m == 'trigger_confirmed':
        quality_score += Decimal('18')
        risk_flags.append('momentum_expansion')
    elif environment_snapshot.context_5m == 'trigger_pending':
        quality_score += Decimal('10')
        risk_flags.append('momentum_pending')
    else:
        quality_score += Decimal('3')
        risk_flags.append('momentum_missing')

    # Alignment confidence (soft)
    alignment_confidence = getattr(environment_snapshot, 'alignment_confidence', 'high')
    if alignment_confidence == 'high':
        quality_score += Decimal('18')
    elif alignment_confidence == 'medium':
        quality_score += Decimal('10')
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
    rv = indicator_snapshots['15m'].relative_volume
    if rv >= Decimal('1.5'):
        quality_score += Decimal('12')
    elif rv >= Decimal('1.0'):
        quality_score += Decimal('7')
    else:
        quality_score += Decimal('2')
        risk_flags.append('low_volume_breakout')

    # Minimum quality gate
    if quality_score < Decimal('30'):
        raise ValueError(f'breakout_confirm quality too low ({quality_score})')

    risk_flags = _append_volatility_risk_flags(risk_flags, indicator_snapshots['15m'])
    position_hint = 'medium' if rr_estimate >= Decimal('1.8') else 'light'

    return SignalCandidate(
        signal_uuid=f'sig_{uuid4().hex[:16]}',
        symbol=symbol,
        setup_type='breakout_confirm',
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
        confidence_level='high' if quality_score >= Decimal('60') else 'medium',
        position_hint=position_hint,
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
