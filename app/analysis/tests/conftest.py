from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest


@pytest.fixture
def uptrend_candles() -> list[dict[str, object]]:
    candles: list[dict[str, object]] = []
    start = datetime(2026, 4, 8, 0, 0, tzinfo=UTC)
    price = Decimal('84000')

    for index in range(80):
        open_price = price + Decimal(index * 8)
        close_price = open_price + Decimal('12')
        low_price = open_price - Decimal('6')
        high_price = close_price + Decimal('8')
        candles.append(
            {
                'symbol': 'BTCUSDT',
                'timeframe': '15m',
                'candle_time': start + timedelta(minutes=15 * index),
                'open': open_price,
                'high': high_price,
                'low': low_price,
                'close': close_price,
                'volume': Decimal('1000') + Decimal(index * 10),
                'source': 'fixture',
            }
        )

    return candles


@pytest.fixture
def multi_timeframe_candles() -> dict[str, list[dict[str, object]]]:
    base_time = datetime(2026, 4, 8, 0, 0, tzinfo=UTC)
    config = {
        '4h': {'count': 60, 'step': Decimal('55'), 'minutes': 240, 'start': Decimal('76000')},
        '1h': {'count': 80, 'step': Decimal('25'), 'minutes': 60, 'start': Decimal('81000')},
        '15m': {'count': 80, 'step': Decimal('8'), 'minutes': 15, 'start': Decimal('84000')},
        '5m': {'count': 80, 'step': Decimal('4'), 'minutes': 5, 'start': Decimal('84120')},
    }
    result: dict[str, list[dict[str, object]]] = {}

    for timeframe, values in config.items():
        candles: list[dict[str, object]] = []
        for index in range(values['count']):
            open_price = values['start'] + values['step'] * Decimal(index)
            close_price = open_price + Decimal('10')
            low_price = open_price - Decimal('5')
            high_price = close_price + Decimal('6')
            candles.append(
                {
                    'symbol': 'BTCUSDT',
                    'timeframe': timeframe,
                    'candle_time': base_time + timedelta(minutes=values['minutes'] * index),
                    'open': open_price,
                    'high': high_price,
                    'low': low_price,
                    'close': close_price,
                    'volume': Decimal('1000') + Decimal(index * 12),
                    'source': 'fixture',
                }
            )

        result[timeframe] = candles

    return result


@pytest.fixture
def breakout_multi_timeframe_candles() -> dict[str, list[dict[str, object]]]:
    base_time = datetime(2026, 4, 8, 0, 0, tzinfo=UTC)
    result: dict[str, list[dict[str, object]]] = {}

    trend_config = {
        '4h': {'count': 60, 'step': Decimal('60'), 'minutes': 240, 'start': Decimal('76000')},
        '1h': {'count': 80, 'step': Decimal('28'), 'minutes': 60, 'start': Decimal('81000')},
        '5m': {'count': 80, 'step': Decimal('6'), 'minutes': 5, 'start': Decimal('84200')},
    }

    for timeframe, values in trend_config.items():
        candles: list[dict[str, object]] = []
        for index in range(values['count']):
            open_price = values['start'] + values['step'] * Decimal(index)
            close_price = open_price + Decimal('14')
            low_price = open_price - Decimal('4')
            high_price = close_price + Decimal('7')
            candles.append(
                {
                    'symbol': 'BTCUSDT',
                    'timeframe': timeframe,
                    'candle_time': base_time + timedelta(minutes=values['minutes'] * index),
                    'open': open_price,
                    'high': high_price,
                    'low': low_price,
                    'close': close_price,
                    'volume': Decimal('1200') + Decimal(index * 14),
                    'source': 'fixture',
                }
            )
        result[timeframe] = candles

    candles_15m: list[dict[str, object]] = []
    price = Decimal('84000')
    for index in range(72):
        open_price = price + Decimal(index * 3)
        close_price = open_price + Decimal('5')
        low_price = open_price - Decimal('4')
        high_price = close_price + Decimal('4')
        candles_15m.append(
            {
                'symbol': 'BTCUSDT',
                'timeframe': '15m',
                'candle_time': base_time + timedelta(minutes=15 * index),
                'open': open_price,
                'high': high_price,
                'low': low_price,
                'close': close_price,
                'volume': Decimal('900') + Decimal(index * 9),
                'source': 'fixture',
            }
        )

    breakout_base = candles_15m[-1]['close']  # type: ignore[index]
    assert isinstance(breakout_base, Decimal)
    for extra_index in range(8):
        open_price = breakout_base + Decimal(extra_index * 18)
        close_price = open_price + Decimal('24')
        low_price = open_price - Decimal('3')
        high_price = close_price + Decimal('9')
        candles_15m.append(
            {
                'symbol': 'BTCUSDT',
                'timeframe': '15m',
                'candle_time': base_time + timedelta(minutes=15 * (72 + extra_index)),
                'open': open_price,
                'high': high_price,
                'low': low_price,
                'close': close_price,
                'volume': Decimal('1800') + Decimal(extra_index * 180),
                'source': 'fixture',
            }
        )

    result['15m'] = candles_15m
    return result


@pytest.fixture
def fake_break_multi_timeframe_candles() -> dict[str, list[dict[str, object]]]:
    base_time = datetime(2026, 4, 8, 0, 0, tzinfo=UTC)
    result: dict[str, list[dict[str, object]]] = {}
    trend_config = {
        '4h': {'count': 60, 'step': Decimal('48'), 'minutes': 240, 'start': Decimal('76000')},
        '1h': {'count': 80, 'step': Decimal('24'), 'minutes': 60, 'start': Decimal('81000')},
        '5m': {'count': 80, 'step': Decimal('5'), 'minutes': 5, 'start': Decimal('84120')},
    }

    for timeframe, values in trend_config.items():
        candles: list[dict[str, object]] = []
        for index in range(values['count']):
            open_price = values['start'] + values['step'] * Decimal(index)
            close_price = open_price + Decimal('12')
            low_price = open_price - Decimal('5')
            high_price = close_price + Decimal('6')
            candles.append(
                {
                    'symbol': 'BTCUSDT',
                    'timeframe': timeframe,
                    'candle_time': base_time + timedelta(minutes=values['minutes'] * index),
                    'open': open_price,
                    'high': high_price,
                    'low': low_price,
                    'close': close_price,
                    'volume': Decimal('1100') + Decimal(index * 12),
                    'source': 'fixture',
                }
            )
        result[timeframe] = candles

    candles_15m: list[dict[str, object]] = []
    for index in range(79):
        open_price = Decimal('84000') + Decimal(index * 7)
        close_price = open_price + Decimal('9')
        low_price = open_price - Decimal('4')
        high_price = close_price + Decimal('5')
        candles_15m.append(
            {
                'symbol': 'BTCUSDT',
                'timeframe': '15m',
                'candle_time': base_time + timedelta(minutes=15 * index),
                'open': open_price,
                'high': high_price,
                'low': low_price,
                'close': close_price,
                'volume': Decimal('950') + Decimal(index * 10),
                'source': 'fixture',
            }
        )

    prior_lows = [item['low'] for item in candles_15m[-20:]]
    support_break = min(prior_lows) - Decimal('45')  # type: ignore[arg-type]
    last_open = candles_15m[-1]['close']  # type: ignore[index]
    assert isinstance(last_open, Decimal)
    candles_15m.append(
        {
            'symbol': 'BTCUSDT',
            'timeframe': '15m',
            'candle_time': base_time + timedelta(minutes=15 * 79),
            'open': last_open - Decimal('12'),
            'high': last_open + Decimal('18'),
            'low': support_break,
            'close': last_open + Decimal('10'),
            'volume': Decimal('2600'),
            'source': 'fixture',
        }
    )

    result['15m'] = candles_15m
    return result
