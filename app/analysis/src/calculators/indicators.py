from __future__ import annotations

from decimal import Decimal

from src.models import Candle, IndicatorSnapshot


def calculate_indicator_snapshot(
    symbol: str,
    timeframe: str,
    candles: list[Candle],
) -> IndicatorSnapshot:
    ordered = sorted(candles, key=lambda candle: candle.candle_time)
    closes = [candle.close for candle in ordered]
    highs = [candle.high for candle in ordered]
    lows = [candle.low for candle in ordered]
    volumes = [candle.volume for candle in ordered]

    ema7 = _ema(closes, 7)
    ema21 = _ema(closes, 21)
    ema55 = _ema(closes, 55)
    ema100 = _ema(closes, 100)
    ema200 = _ema(closes, 200)
    atr = _atr(highs, lows, closes, 14)
    volatility_score = _volatility_score(ordered)
    trend_slope_score = _trend_slope_score(closes, ema21)
    volume_sma20 = _volume_sma(volumes, 20)
    relative_volume = _relative_volume(volumes, volume_sma20)
    volume_trend = _volume_trend(volumes, 5)

    return IndicatorSnapshot(
        symbol=symbol,
        timeframe=timeframe,
        snapshot_time=ordered[-1].candle_time,
        ema7=ema7,
        ema21=ema21,
        ema55=ema55,
        ema100=ema100,
        ema200=ema200,
        atr=atr,
        volatility_score=volatility_score,
        trend_slope_score=trend_slope_score,
        volume_sma20=volume_sma20,
        relative_volume=relative_volume,
        volume_trend=volume_trend,
    )


def _ema(values: list[Decimal], period: int) -> Decimal:
    if not values:
        return Decimal('0')
    alpha = Decimal('2') / Decimal(period + 1)
    current = values[0]
    for value in values[1:]:
        current = (value * alpha) + (current * (Decimal('1') - alpha))
    return current.quantize(Decimal('0.0001'))


def _atr(
    highs: list[Decimal],
    lows: list[Decimal],
    closes: list[Decimal],
    period: int,
) -> Decimal:
    true_ranges: list[Decimal] = []
    previous_close = closes[0]
    for high, low, close in zip(highs, lows, closes, strict=True):
        true_range = max(high - low, abs(high - previous_close), abs(low - previous_close))
        true_ranges.append(true_range)
        previous_close = close

    window = true_ranges[-period:] if len(true_ranges) >= period else true_ranges
    return (sum(window, Decimal('0')) / Decimal(len(window))).quantize(Decimal('0.0001'))


def _volatility_score(candles: list[Candle]) -> Decimal:
    window = candles[-20:] if len(candles) >= 20 else candles
    average_range_pct = sum(
        ((candle.high - candle.low) / candle.close) * Decimal('100')
        for candle in window
        if candle.close > 0
    ) / Decimal(len(window))
    score = min(Decimal('100'), average_range_pct * Decimal('12'))
    return score.quantize(Decimal('0.0001'))


def _trend_slope_score(closes: list[Decimal], ema21: Decimal) -> Decimal:
    if len(closes) < 10:
        return Decimal('50.0000')
    baseline = closes[-10]
    recent_price = closes[-1]
    change_pct = ((recent_price - baseline) / baseline) * Decimal('100')
    ema_bias = ((recent_price - ema21) / ema21) * Decimal('100')
    score = Decimal('50') + (change_pct * Decimal('55')) + (ema_bias * Decimal('10'))
    score = max(Decimal('0'), min(Decimal('100'), score))
    return score.quantize(Decimal('0.0001'))


def _volume_sma(volumes: list[Decimal], period: int) -> Decimal:
    window = volumes[-period:] if len(volumes) >= period else volumes
    if not window:
        return Decimal('0')
    return (sum(window, Decimal('0')) / Decimal(len(window))).quantize(Decimal('0.0001'))


def _relative_volume(volumes: list[Decimal], volume_sma: Decimal) -> Decimal:
    if not volumes or volume_sma <= Decimal('0'):
        return Decimal('1.0000')
    latest_volume = volumes[-1]
    return (latest_volume / volume_sma).quantize(Decimal('0.0001'))


def _volume_trend(volumes: list[Decimal], period: int) -> str:
    window = volumes[-period:] if len(volumes) >= period else volumes
    if len(window) < 3:
        return 'flat'
    increases = sum(1 for i in range(1, len(window)) if window[i] > window[i - 1])
    ratio = increases / (len(window) - 1)
    if ratio >= 0.6:
        return 'increasing'
    if ratio <= 0.4:
        return 'decreasing'
    return 'flat'
