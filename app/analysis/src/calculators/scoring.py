from __future__ import annotations

from decimal import Decimal

from src.models import (
    EnvironmentSnapshot,
    IndicatorSnapshot,
    SignalCandidate,
    SignalScore,
    StructureSnapshot,
)


def score_trend_pullback_candidate(
    candidate: SignalCandidate,
    environment_snapshot: EnvironmentSnapshot,
    structure_snapshots: dict[str, StructureSnapshot],
    indicator_snapshots: dict[str, IndicatorSnapshot],
) -> SignalScore:
    environment = _environment_alignment_score(environment_snapshot)
    structure = (
        Decimal('16')
        if structure_snapshots['1h'].structure_health == 'healthy'
        else Decimal('10')
    )
    location = _location_score(
        candidate,
        structure_snapshots['15m'],
        indicator_snapshots['15m'],
    )
    trigger = (
        Decimal('15')
        if environment_snapshot.context_5m in {'trigger_confirmed', 'trigger_pending'}
        else Decimal('8')
    )
    risk_adjust = _risk_score(candidate.rr_estimate)
    volume = _pullback_volume_score(indicator_snapshots['15m'])
    breakdown = {
        'environment': environment,
        'structure': structure,
        'location': location,
        'trigger': trigger,
        'risk_adjust': risk_adjust,
        'volume': volume,
    }
    rule_score = sum(breakdown.values(), Decimal('0'))
    final_score = rule_score
    signal_status = 'scored' if rule_score >= Decimal('50') else 'invalidated'
    position_hint = _resolve_position_hint(candidate, final_score)

    return SignalScore(
        signal_uuid=candidate.signal_uuid,
        symbol=candidate.symbol,
        timeframe='15m',
        rule_score=rule_score.quantize(Decimal('0.0001')),
        llm_score=None,
        final_score=final_score.quantize(Decimal('0.0001')),
        position_hint=position_hint,
        signal_status=signal_status,
        score_breakdown={
            key: value.quantize(Decimal('0.0001'))
            for key, value in breakdown.items()
        },
    )


def score_breakout_confirm_candidate(
    candidate: SignalCandidate,
    environment_snapshot: EnvironmentSnapshot,
    structure_snapshots: dict[str, StructureSnapshot],
    indicator_snapshots: dict[str, IndicatorSnapshot],
) -> SignalScore:
    environment = _environment_alignment_score(environment_snapshot)
    structure = (
        Decimal('17')
        if structure_snapshots['1h'].structure_health == 'healthy'
        else Decimal('9')
    )
    breakout_quality = _breakout_quality_score(
        structure_snapshots['15m'],
        indicator_snapshots['15m'],
    )
    confirmation = (
        Decimal('18')
        if environment_snapshot.context_5m == 'trigger_confirmed'
        else Decimal('13')
    )
    risk_adjust = _risk_score(candidate.rr_estimate)
    volume = _breakout_volume_score(indicator_snapshots['15m'])
    breakdown = {
        'environment': environment,
        'structure': structure,
        'breakout_quality': breakout_quality,
        'confirmation': confirmation,
        'risk_adjust': risk_adjust,
        'volume': volume,
    }
    rule_score = sum(breakdown.values(), Decimal('0'))
    final_score = rule_score
    signal_status = 'scored' if rule_score >= Decimal('50') else 'invalidated'
    position_hint = _resolve_position_hint(candidate, final_score)

    return SignalScore(
        signal_uuid=candidate.signal_uuid,
        symbol=candidate.symbol,
        timeframe='15m',
        rule_score=rule_score.quantize(Decimal('0.0001')),
        llm_score=None,
        final_score=final_score.quantize(Decimal('0.0001')),
        position_hint=position_hint,
        signal_status=signal_status,
        score_breakdown={
            key: value.quantize(Decimal('0.0001'))
            for key, value in breakdown.items()
        },
    )


def score_fake_break_reversal_candidate(
    candidate: SignalCandidate,
    environment_snapshot: EnvironmentSnapshot,
    structure_snapshots: dict[str, StructureSnapshot],
    indicator_snapshots: dict[str, IndicatorSnapshot],
) -> SignalScore:
    structure_15m = structure_snapshots['15m']
    indicator_15m = indicator_snapshots['15m']
    entry_mid = (candidate.entry_zone_low + candidate.entry_zone_high) / Decimal('2')
    boundary_distance = (
        abs(entry_mid - structure_15m.support_zone_high)
        if candidate.direction == 'long'
        else abs(structure_15m.resistance_zone_low - entry_mid)
    )
    location = (
        Decimal('24')
        if boundary_distance <= indicator_15m.atr
        else Decimal('17')
        if boundary_distance <= indicator_15m.atr * Decimal('2')
        else Decimal('10')
    )
    fake_break_quality = (
        Decimal('14')
        if (
            candidate.direction == 'long'
            and structure_15m.fake_break_status == 'fake_breakdown'
            and structure_15m.distance_to_support <= indicator_15m.atr
        )
        or (
            candidate.direction == 'short'
            and structure_15m.fake_break_status == 'fake_breakout'
            and structure_15m.distance_to_resistance <= indicator_15m.atr
        )
        else Decimal('9')
    )
    trigger_confirmation = (
        Decimal('18')
        if environment_snapshot.context_5m == 'trigger_confirmed'
        else Decimal('11')
    )
    environment_match = _environment_alignment_score(environment_snapshot, max_score=Decimal('13'), min_score=Decimal('6'))
    risk_adjust = (
        Decimal('14')
        if candidate.rr_estimate >= Decimal('2')
        else Decimal('10')
        if candidate.rr_estimate >= Decimal('1.5')
        else Decimal('5')
    )
    structure = (
        Decimal('9')
        if structure_snapshots['1h'].structure_health == 'healthy'
        else Decimal('5')
    )
    volume = _fake_break_volume_score(indicator_15m)
    breakdown = {
        'location': location,
        'fake_break_quality': fake_break_quality,
        'trigger_confirmation': trigger_confirmation,
        'environment_match': environment_match,
        'risk_adjust': risk_adjust,
        'structure': structure,
        'volume': volume,
    }
    rule_score = sum(breakdown.values(), Decimal('0'))
    final_score = rule_score
    signal_status = 'scored' if rule_score >= Decimal('50') else 'invalidated'
    position_hint = _resolve_position_hint(candidate, final_score)

    return SignalScore(
        signal_uuid=candidate.signal_uuid,
        symbol=candidate.symbol,
        timeframe='15m',
        rule_score=rule_score.quantize(Decimal('0.0001')),
        llm_score=None,
        final_score=final_score.quantize(Decimal('0.0001')),
        position_hint=position_hint,
        signal_status=signal_status,
        score_breakdown={
            key: value.quantize(Decimal('0.0001'))
            for key, value in breakdown.items()
        },
    )


def _location_score(
    candidate: SignalCandidate,
    structure_15m: StructureSnapshot,
    indicators_15m: IndicatorSnapshot,
) -> Decimal:
    entry_mid = (candidate.entry_zone_low + candidate.entry_zone_high) / Decimal('2')
    distance = abs(structure_15m.support_zone_high - entry_mid)
    if distance <= indicators_15m.atr:
        return Decimal('16')
    if distance <= indicators_15m.atr * Decimal('2'):
        return Decimal('13')
    return Decimal('9')


def _risk_score(rr_estimate: Decimal) -> Decimal:
    if rr_estimate >= Decimal('2'):
        return Decimal('18')
    if rr_estimate >= Decimal('1.5'):
        return Decimal('14')
    return Decimal('8')


def _breakout_quality_score(
    structure_15m: StructureSnapshot,
    indicators_15m: IndicatorSnapshot,
) -> Decimal:
    if (
        structure_15m.breakout_status == 'breakout_confirmed'
        and indicators_15m.trend_slope_score >= Decimal('70')
    ):
        return Decimal('18')
    if structure_15m.breakout_status == 'breakout_confirmed':
        return Decimal('14')
    return Decimal('8')


def _pullback_volume_score(indicators_15m: IndicatorSnapshot) -> Decimal:
    """Healthy pullbacks show decreasing volume."""
    if indicators_15m.volume_trend == 'decreasing':
        return Decimal('10')
    if indicators_15m.volume_trend == 'flat':
        return Decimal('6')
    return Decimal('3')


def _breakout_volume_score(indicators_15m: IndicatorSnapshot) -> Decimal:
    """Breakouts should be confirmed by above-average volume."""
    rv = indicators_15m.relative_volume
    if rv >= Decimal('1.5'):
        return Decimal('12')
    if rv >= Decimal('1.0'):
        return Decimal('7')
    return Decimal('3')


def _fake_break_volume_score(indicators_15m: IndicatorSnapshot) -> Decimal:
    """Fake breaks are more reliable on low volume (failed conviction)."""
    rv = indicators_15m.relative_volume
    if rv < Decimal('0.8'):
        return Decimal('10')
    if rv < Decimal('1.2'):
        return Decimal('6')
    return Decimal('3')


def _environment_alignment_score(
    environment_snapshot: EnvironmentSnapshot,
    max_score: Decimal = Decimal('18'),
    min_score: Decimal = Decimal('8'),
) -> Decimal:
    mid_score = (max_score + min_score) / Decimal('2')
    confidence = getattr(environment_snapshot, 'alignment_confidence', 'high')
    if confidence == 'high':
        return max_score
    if confidence == 'medium':
        return mid_score + (max_score - mid_score) / Decimal('2')
    if confidence == 'low':
        return mid_score
    return min_score


def _resolve_position_hint(candidate: SignalCandidate, final_score: Decimal) -> str:
    # Phase 4 风控细化：高风险或 RR 不足时，分析层先把仓位建议收敛为轻仓。
    if len(candidate.risk_flags) >= 3 or candidate.rr_estimate < Decimal('1.5'):
        return 'light'

    if final_score >= Decimal('90') and candidate.rr_estimate >= Decimal('2'):
        return 'heavy'

    if final_score >= Decimal('80'):
        return 'medium'

    return 'light'
