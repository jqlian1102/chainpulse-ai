from __future__ import annotations

from decimal import Decimal

from src.models import Candle, IndicatorSnapshot, StructureSnapshot


def calculate_structure_snapshot(
    symbol: str,
    timeframe: str,
    candles: list[Candle],
    indicator_snapshot: IndicatorSnapshot,
) -> StructureSnapshot:
    ordered = sorted(candles, key=lambda candle: candle.candle_time)
    recent = ordered[-20:] if len(ordered) >= 20 else ordered
    prior_recent = recent[:-1] if len(recent) > 1 else recent
    latest = ordered[-1]
    recent_high = max(candle.high for candle in recent)
    recent_low = min(candle.low for candle in recent)
    prior_recent_high = max(candle.high for candle in prior_recent)
    prior_recent_low = min(candle.low for candle in prior_recent)

    atr = indicator_snapshot.atr
    zone_buffer = max(atr * Decimal('0.35'), Decimal('1'))
    breakout_buffer = max(atr * Decimal('0.15'), Decimal('1'))

    # --- Swing point based support/resistance ---
    swing_highs = _find_swing_highs(ordered, left=3, right=2)
    swing_lows = _find_swing_lows(ordered, left=3, right=2)

    # Cluster swing points into zones and pick the nearest relevant ones
    support_center, resistance_center = _resolve_support_resistance(
        swing_highs=swing_highs,
        swing_lows=swing_lows,
        current_price=latest.close,
        atr=atr,
        ordered=ordered,
    )

    support_zone_low = support_center - zone_buffer
    support_zone_high = support_center + zone_buffer
    resistance_zone_low = resistance_center - zone_buffer
    resistance_zone_high = resistance_center + zone_buffer
    distance_to_support = latest.close - support_zone_high
    distance_to_resistance = resistance_zone_low - latest.close

    trend_up = indicator_snapshot.ema21 > indicator_snapshot.ema55 > indicator_snapshot.ema100
    trend_down = indicator_snapshot.ema21 < indicator_snapshot.ema55 < indicator_snapshot.ema100

    # --- Fake break detection (independent of trend) ---
    fake_breakout = (
        latest.high >= prior_recent_high + breakout_buffer
        and latest.close <= prior_recent_high - breakout_buffer
    )
    fake_breakdown = (
        latest.low <= prior_recent_low - breakout_buffer
        and latest.close >= prior_recent_low + breakout_buffer
    )
    if fake_breakout:
        fake_break_status = 'fake_breakout'
    elif fake_breakdown:
        fake_break_status = 'fake_breakdown'
    else:
        fake_break_status = 'none'

    if trend_up:
        structure_label = (
            'pullback_in_uptrend'
            if distance_to_support <= atr * Decimal('2.5')
            else 'uptrend_strong'
        )
        breakout_status = (
            'breakout_confirmed'
            if latest.close >= prior_recent_high + breakout_buffer
            else 'breakout_pending'
        )
        structure_health = 'healthy'
    elif trend_down:
        structure_label = 'pullback_in_downtrend'
        breakout_status = (
            'breakdown_confirmed'
            if latest.close <= prior_recent_low - breakout_buffer
            else 'breakout_pending'
        )
        structure_health = 'healthy'
    else:
        structure_label = 'range_balanced'
        breakout_status = 'breakout_pending'
        structure_health = 'warning'

    return StructureSnapshot(
        symbol=symbol,
        timeframe=timeframe,
        snapshot_time=latest.candle_time,
        structure_label=structure_label,
        recent_high=recent_high.quantize(Decimal('0.0001')),
        recent_low=recent_low.quantize(Decimal('0.0001')),
        breakout_status=breakout_status,
        fake_break_status=fake_break_status,
        structure_health=structure_health,
        support_zone_low=support_zone_low.quantize(Decimal('0.0001')),
        support_zone_high=support_zone_high.quantize(Decimal('0.0001')),
        resistance_zone_low=resistance_zone_low.quantize(Decimal('0.0001')),
        resistance_zone_high=resistance_zone_high.quantize(Decimal('0.0001')),
        distance_to_support=distance_to_support.quantize(Decimal('0.0001')),
        distance_to_resistance=distance_to_resistance.quantize(Decimal('0.0001')),
    )


def _find_swing_highs(candles: list[Candle], left: int = 3, right: int = 2) -> list[Candle]:
    """Identify swing high points where the high is greater than or equal to
    the highs of ``left`` candles to the left and ``right`` candles to the right."""
    swings: list[Candle] = []
    for i in range(left, len(candles) - right):
        high = candles[i].high
        if (
            all(high >= candles[i - j].high for j in range(1, left + 1))
            and all(high >= candles[i + j].high for j in range(1, right + 1))
        ):
            swings.append(candles[i])
    return swings


def _find_swing_lows(candles: list[Candle], left: int = 3, right: int = 2) -> list[Candle]:
    """Identify swing low points where the low is less than or equal to
    the lows of ``left`` candles to the left and ``right`` candles to the right."""
    swings: list[Candle] = []
    for i in range(left, len(candles) - right):
        low = candles[i].low
        if (
            all(low <= candles[i - j].low for j in range(1, left + 1))
            and all(low <= candles[i + j].low for j in range(1, right + 1))
        ):
            swings.append(candles[i])
    return swings


def _cluster_levels(prices: list[Decimal], cluster_radius: Decimal) -> list[Decimal]:
    """Group nearby price levels into clusters and return the mean of each cluster."""
    if not prices:
        return []
    sorted_prices = sorted(prices)
    clusters: list[list[Decimal]] = [[sorted_prices[0]]]
    for price in sorted_prices[1:]:
        if price - clusters[-1][-1] <= cluster_radius:
            clusters[-1].append(price)
        else:
            clusters.append([price])
    return [sum(c, Decimal('0')) / Decimal(len(c)) for c in clusters]


def _resolve_support_resistance(
    swing_highs: list[Candle],
    swing_lows: list[Candle],
    current_price: Decimal,
    atr: Decimal,
    ordered: list[Candle],
) -> tuple[Decimal, Decimal]:
    """Pick the best support (below price) and resistance (above price) from
    swing-point clusters. Falls back to simple min/max over the last 8 candles
    when swing detection yields no usable levels."""
    cluster_radius = max(atr * Decimal('0.5'), Decimal('1'))

    # Support candidates from swing lows
    low_prices = [c.low for c in swing_lows]
    support_levels = [lv for lv in _cluster_levels(low_prices, cluster_radius) if lv < current_price]

    # Resistance candidates from swing highs
    high_prices = [c.high for c in swing_highs]
    resistance_levels = [lv for lv in _cluster_levels(high_prices, cluster_radius) if lv > current_price]

    # Fallback: simple min/max over last 8 candles
    tail = ordered[-8:]
    fallback_support = min(c.low for c in tail)
    fallback_resistance = max(c.high for c in tail)

    support_center = max(support_levels) if support_levels else fallback_support
    resistance_center = min(resistance_levels) if resistance_levels else fallback_resistance

    # Sanity: ensure support < resistance
    if support_center >= resistance_center:
        support_center = fallback_support
        resistance_center = fallback_resistance

    return support_center, resistance_center
