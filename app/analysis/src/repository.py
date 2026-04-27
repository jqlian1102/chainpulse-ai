from __future__ import annotations

from collections import defaultdict
from copy import deepcopy
from dataclasses import asdict
from datetime import datetime
from decimal import Decimal
from json import dumps
from typing import Protocol

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from src.models import (
    Candle,
    EnvironmentSnapshot,
    IndicatorSnapshot,
    SignalCandidate,
    SignalScore,
    StructureSnapshot,
)

INDICATOR_SNAPSHOT_REQUIRED_COLUMNS = (
    'symbol',
    'timeframe',
    'snapshot_time',
    'ema7',
    'ema21',
    'ema55',
    'ema100',
    'ema200',
    'atr',
    'volatility_score',
    'trend_slope_score',
)
INDICATOR_SNAPSHOT_OPTIONAL_COLUMNS = (
    'volume_sma20',
    'relative_volume',
    'volume_trend',
)
INDICATOR_SNAPSHOT_OPTIONAL_DEFAULTS: dict[str, Decimal | str] = {
    'volume_sma20': Decimal('0'),
    'relative_volume': Decimal('1'),
    'volume_trend': 'flat',
}
ENVIRONMENT_SNAPSHOT_REQUIRED_COLUMNS = (
    'symbol',
    'snapshot_time',
    'environment_label',
    'environment_confidence',
    'strategy_bias',
    'trade_permission',
    'no_trade_reason',
    'context_4h',
    'context_1h',
    'context_15m',
    'context_5m',
    'alignment_status',
    'risk_level',
)
ENVIRONMENT_SNAPSHOT_OPTIONAL_COLUMNS = ('alignment_confidence',)


class AnalysisRepository(Protocol):
    async def upsert_candles(self, candles: list[Candle]) -> int: ...
    async def get_recent_candles(self, symbol: str, timeframe: str, limit: int) -> list[Candle]: ...
    async def get_latest_candle_time(self, symbol: str, timeframe: str) -> datetime | None: ...
    async def save_indicator_snapshot(self, snapshot: IndicatorSnapshot) -> None: ...
    async def get_latest_indicator_snapshot(self, symbol: str, timeframe: str) -> IndicatorSnapshot | None: ...
    async def save_structure_snapshot(self, snapshot: StructureSnapshot) -> None: ...
    async def get_latest_structure_snapshot(self, symbol: str, timeframe: str) -> StructureSnapshot | None: ...
    async def save_environment_snapshot(self, snapshot: EnvironmentSnapshot) -> None: ...
    async def get_latest_environment_snapshot(self, symbol: str) -> EnvironmentSnapshot | None: ...
    async def create_signal_candidate(self, candidate: SignalCandidate) -> None: ...
    async def save_signal_score(self, score: SignalScore) -> None: ...
    async def list_signal_events(self, signal_uuid: str) -> list[dict[str, object]]: ...
    async def list_score_breakdowns(self, signal_uuid: str) -> list[dict[str, object]]: ...
    async def list_signals(self, symbol: str | None = None) -> list[SignalCandidate]: ...


class InMemoryAnalysisRepository:
    def __init__(self) -> None:
        self._candles: dict[tuple[str, str], dict[datetime, Candle]] = defaultdict(dict)
        self._indicator_snapshots: dict[tuple[str, str], IndicatorSnapshot] = {}
        self._structure_snapshots: dict[tuple[str, str], StructureSnapshot] = {}
        self._environment_snapshots: dict[str, EnvironmentSnapshot] = {}
        self._signals: dict[str, SignalCandidate] = {}
        self._signal_events: dict[str, list[dict[str, object]]] = defaultdict(list)
        self._score_breakdowns: dict[str, list[dict[str, object]]] = defaultdict(list)

    async def upsert_candles(self, candles: list[Candle]) -> int:
        inserted = 0
        for candle in candles:
            key = (candle.symbol, candle.timeframe)
            existing = self._candles[key].get(candle.candle_time)
            if existing is None:
                inserted += 1
            self._candles[key][candle.candle_time] = candle
        return inserted

    async def get_recent_candles(self, symbol: str, timeframe: str, limit: int) -> list[Candle]:
        rows = sorted(
            self._candles[(symbol, timeframe)].values(),
            key=lambda candle: candle.candle_time,
        )
        return rows[-limit:]

    async def get_latest_candle_time(self, symbol: str, timeframe: str) -> datetime | None:
        recent = await self.get_recent_candles(symbol, timeframe, 1)
        return recent[-1].candle_time if recent else None

    async def save_indicator_snapshot(self, snapshot: IndicatorSnapshot) -> None:
        self._indicator_snapshots[(snapshot.symbol, snapshot.timeframe)] = snapshot

    async def get_latest_indicator_snapshot(
        self,
        symbol: str,
        timeframe: str,
    ) -> IndicatorSnapshot | None:
        return self._indicator_snapshots.get((symbol, timeframe))

    async def save_structure_snapshot(self, snapshot: StructureSnapshot) -> None:
        self._structure_snapshots[(snapshot.symbol, snapshot.timeframe)] = snapshot

    async def get_latest_structure_snapshot(
        self,
        symbol: str,
        timeframe: str,
    ) -> StructureSnapshot | None:
        return self._structure_snapshots.get((symbol, timeframe))

    async def save_environment_snapshot(self, snapshot: EnvironmentSnapshot) -> None:
        self._environment_snapshots[snapshot.symbol] = snapshot

    async def get_latest_environment_snapshot(self, symbol: str) -> EnvironmentSnapshot | None:
        return self._environment_snapshots.get(symbol)

    async def create_signal_candidate(self, candidate: SignalCandidate) -> None:
        self._signals[candidate.signal_uuid] = candidate
        self._signal_events[candidate.signal_uuid].append(
            {
                'event_type': 'signal_created',
                'from_status': None,
                'to_status': candidate.signal_status,
                'event_payload': {'setup_type': candidate.setup_type},
            }
        )

    async def save_signal_score(self, score: SignalScore) -> None:
        candidate = self._signals[score.signal_uuid]
        candidate.rule_score = score.rule_score
        candidate.llm_score = score.llm_score
        candidate.final_score = score.final_score
        candidate.position_hint = score.position_hint
        previous_status = candidate.signal_status
        candidate.signal_status = score.signal_status
        candidate.score_breakdown = deepcopy(score.score_breakdown)
        self._score_breakdowns[score.signal_uuid] = [
            {
                'score_item': key,
                'score_value': value,
                'max_value': Decimal('20'),
                'score_source': 'rule',
            }
            for key, value in score.score_breakdown.items()
        ]
        self._signal_events[score.signal_uuid].append(
            {
                'event_type': 'signal_scored',
                'from_status': previous_status,
                'to_status': score.signal_status,
                'event_payload': {'rule_score': score.rule_score},
            }
        )

    async def list_signal_events(self, signal_uuid: str) -> list[dict[str, object]]:
        return list(self._signal_events[signal_uuid])

    async def list_score_breakdowns(self, signal_uuid: str) -> list[dict[str, object]]:
        return list(self._score_breakdowns[signal_uuid])

    async def list_signals(self, symbol: str | None = None) -> list[SignalCandidate]:
        values = list(self._signals.values())
        if symbol:
            values = [item for item in values if item.symbol == symbol]
        return values


class PostgresAnalysisRepository:
    def __init__(self, database_url: str) -> None:
        self.database_url = database_url
        self._table_columns_cache: dict[str, tuple[str, ...]] = {}

    async def _connect(self):  # type: ignore[no-untyped-def]
        import psycopg

        return await psycopg.AsyncConnection.connect(self.database_url)

    async def upsert_candles(self, candles: list[Candle]) -> int:
        query = """
        INSERT INTO market_candles
          (symbol, timeframe, candle_time, open, high, low, close, volume, source)
        VALUES (%(symbol)s, %(timeframe)s, %(candle_time)s, %(open)s, %(high)s, %(low)s, %(close)s, %(volume)s, %(source)s)
        ON CONFLICT (symbol, timeframe, candle_time)
        DO UPDATE SET
          open = EXCLUDED.open,
          high = EXCLUDED.high,
          low = EXCLUDED.low,
          close = EXCLUDED.close,
          volume = EXCLUDED.volume,
          source = EXCLUDED.source
        """
        async with await self._connect() as connection:
            async with connection.cursor() as cursor:
                for candle in candles:
                    await cursor.execute(query, asdict(candle))
            await connection.commit()
        return len(candles)

    async def get_recent_candles(self, symbol: str, timeframe: str, limit: int) -> list[Candle]:
        query = """
        SELECT symbol, timeframe, candle_time, open, high, low, close, volume, source
        FROM market_candles
        WHERE symbol = %s AND timeframe = %s
        ORDER BY candle_time DESC
        LIMIT %s
        """
        async with await self._connect() as connection:
            async with connection.cursor(row_factory=dict_row) as cursor:
                await cursor.execute(query, (symbol, timeframe, limit))
                rows = await cursor.fetchall()
        return [Candle(**_decimalize_row(row)) for row in reversed(rows)]

    async def get_latest_candle_time(self, symbol: str, timeframe: str) -> datetime | None:
        query = """
        SELECT candle_time
        FROM market_candles
        WHERE symbol = %s AND timeframe = %s
        ORDER BY candle_time DESC
        LIMIT 1
        """
        async with await self._connect() as connection:
            async with connection.cursor() as cursor:
                await cursor.execute(query, (symbol, timeframe))
                row = await cursor.fetchone()
        return row[0] if row else None

    async def save_indicator_snapshot(self, snapshot: IndicatorSnapshot) -> None:
        columns = await self._get_indicator_snapshot_columns()
        query = _build_indicator_snapshot_upsert_query(columns)
        payload = _indicator_snapshot_payload(snapshot, columns)
        await self._write_single(query, payload)

    async def get_latest_indicator_snapshot(self, symbol: str, timeframe: str) -> IndicatorSnapshot | None:
        columns = await self._get_indicator_snapshot_columns()
        row = await self._fetch_latest(
            _build_indicator_snapshot_select_query(columns),
            (symbol, timeframe),
        )
        return _row_to_indicator_snapshot(row) if row else None

    async def save_structure_snapshot(self, snapshot: StructureSnapshot) -> None:
        query = """
        INSERT INTO structure_snapshots
          (symbol, timeframe, snapshot_time, structure_label, recent_high, recent_low, breakout_status, fake_break_status, structure_health,
           support_zone_low, support_zone_high, resistance_zone_low, resistance_zone_high, distance_to_support, distance_to_resistance)
        VALUES
          (%(symbol)s, %(timeframe)s, %(snapshot_time)s, %(structure_label)s, %(recent_high)s, %(recent_low)s, %(breakout_status)s, %(fake_break_status)s, %(structure_health)s,
           %(support_zone_low)s, %(support_zone_high)s, %(resistance_zone_low)s, %(resistance_zone_high)s, %(distance_to_support)s, %(distance_to_resistance)s)
        ON CONFLICT (symbol, timeframe, snapshot_time)
        DO UPDATE SET
          structure_label = EXCLUDED.structure_label,
          recent_high = EXCLUDED.recent_high,
          recent_low = EXCLUDED.recent_low,
          breakout_status = EXCLUDED.breakout_status,
          fake_break_status = EXCLUDED.fake_break_status,
          structure_health = EXCLUDED.structure_health,
          support_zone_low = EXCLUDED.support_zone_low,
          support_zone_high = EXCLUDED.support_zone_high,
          resistance_zone_low = EXCLUDED.resistance_zone_low,
          resistance_zone_high = EXCLUDED.resistance_zone_high,
          distance_to_support = EXCLUDED.distance_to_support,
          distance_to_resistance = EXCLUDED.distance_to_resistance
        """
        await self._write_single(query, snapshot)

    async def get_latest_structure_snapshot(self, symbol: str, timeframe: str) -> StructureSnapshot | None:
        row = await self._fetch_latest(
            """
            SELECT symbol, timeframe, snapshot_time, structure_label, recent_high, recent_low, breakout_status, fake_break_status, structure_health,
                   support_zone_low, support_zone_high, resistance_zone_low, resistance_zone_high, distance_to_support, distance_to_resistance
            FROM structure_snapshots
            WHERE symbol = %s AND timeframe = %s
            ORDER BY snapshot_time DESC
            LIMIT 1
            """,
            (symbol, timeframe),
        )
        return StructureSnapshot(**_decimalize_row(row)) if row else None

    async def save_environment_snapshot(self, snapshot: EnvironmentSnapshot) -> None:
        columns = await self._get_environment_snapshot_columns()
        query = _build_environment_snapshot_upsert_query(columns)
        payload = _environment_snapshot_payload(snapshot, columns)
        await self._write_single(query, payload)

    async def get_latest_environment_snapshot(self, symbol: str) -> EnvironmentSnapshot | None:
        columns = await self._get_environment_snapshot_columns()
        row = await self._fetch_latest(
            _build_environment_snapshot_select_query(columns),
            (symbol,),
        )
        return _row_to_environment_snapshot(row) if row else None

    async def create_signal_candidate(self, candidate: SignalCandidate) -> None:
        query = """
        INSERT INTO signal_candidates
          (signal_uuid, symbol, setup_type, direction, environment_label, context_4h, context_1h, context_15m, context_5m, alignment_status,
           trigger_status, invalidation_status, entry_zone_low, entry_zone_high, stop_loss, take_profit_1, take_profit_2, rr_estimate,
           confidence_level, position_hint, push_decision, signal_status, risk_flags, score_breakdown, do_reason, no_trade_reason, expires_at)
        VALUES
          (%(signal_uuid)s, %(symbol)s, %(setup_type)s, %(direction)s, %(environment_label)s, %(context_4h)s, %(context_1h)s, %(context_15m)s, %(context_5m)s, %(alignment_status)s,
           %(trigger_status)s, %(invalidation_status)s, %(entry_zone_low)s, %(entry_zone_high)s, %(stop_loss)s, %(take_profit_1)s, %(take_profit_2)s, %(rr_estimate)s,
           %(confidence_level)s, %(position_hint)s, %(push_decision)s, %(signal_status)s, %(risk_flags)s, %(score_breakdown)s, %(do_reason)s, %(no_trade_reason)s, %(expires_at)s)
        ON CONFLICT (signal_uuid)
        DO NOTHING
        """
        payload = asdict(candidate)
        payload['risk_flags'] = _to_jsonb(candidate.risk_flags)
        payload['score_breakdown'] = _to_jsonb(candidate.score_breakdown)
        async with await self._connect() as connection:
            async with connection.cursor() as cursor:
                await cursor.execute(query, payload)
                await cursor.execute(
                    """
                    INSERT INTO signal_events (signal_uuid, event_type, from_status, to_status, event_time, event_payload)
                    VALUES (%s, %s, %s, %s, NOW(), %s)
                    """,
                    (
                        candidate.signal_uuid,
                        'signal_created',
                        None,
                        candidate.signal_status,
                        _to_jsonb({'setup_type': candidate.setup_type}),
                    ),
                )
            await connection.commit()

    async def save_signal_score(self, score: SignalScore) -> None:
        async with await self._connect() as connection:
            async with connection.cursor() as cursor:
                await cursor.execute(
                    """
                    UPDATE signal_candidates
                    SET rule_score = %s,
                        llm_score = %s,
                        final_score = %s,
                        position_hint = %s,
                        signal_status = %s,
                        score_breakdown = %s,
                        updated_at = NOW()
                    WHERE signal_uuid = %s
                    """,
                    (
                        score.rule_score,
                        score.llm_score,
                        score.final_score,
                        score.position_hint,
                        score.signal_status,
                        _to_jsonb(score.score_breakdown),
                        score.signal_uuid,
                    ),
                )
                await cursor.execute(
                    "DELETE FROM signal_score_breakdowns WHERE signal_uuid = %s",
                    (score.signal_uuid,),
                )
                for item, value in score.score_breakdown.items():
                    await cursor.execute(
                        """
                        INSERT INTO signal_score_breakdowns
                          (signal_uuid, score_item, score_value, max_value, score_source, score_reason)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        """,
                        (score.signal_uuid, item, value, Decimal('20'), 'rule', None),
                    )
                await cursor.execute(
                    """
                    INSERT INTO signal_events (signal_uuid, event_type, from_status, to_status, event_time, event_payload)
                    VALUES (%s, %s, %s, %s, NOW(), %s)
                    """,
                    (
                        score.signal_uuid,
                        'signal_scored',
                        'created',
                        score.signal_status,
                        _to_jsonb({'rule_score': score.rule_score}),
                    ),
                )
            await connection.commit()

    async def list_signal_events(self, signal_uuid: str) -> list[dict[str, object]]:
        rows = await self._fetch_all(
            """
            SELECT event_type, from_status, to_status, event_time, event_payload
            FROM signal_events
            WHERE signal_uuid = %s
            ORDER BY event_time ASC
            """,
            (signal_uuid,),
        )
        return rows

    async def list_score_breakdowns(self, signal_uuid: str) -> list[dict[str, object]]:
        rows = await self._fetch_all(
            """
            SELECT score_item, score_value, max_value, score_source, score_reason
            FROM signal_score_breakdowns
            WHERE signal_uuid = %s
            ORDER BY id ASC
            """,
            (signal_uuid,),
        )
        return [_decimalize_row(row) for row in rows]

    async def list_signals(self, symbol: str | None = None) -> list[SignalCandidate]:
        query = """
        SELECT signal_uuid, symbol, setup_type, direction, environment_label, context_4h, context_1h, context_15m, context_5m,
               alignment_status, trigger_status, invalidation_status, entry_zone_low, entry_zone_high, stop_loss, take_profit_1, take_profit_2,
               rr_estimate, confidence_level, position_hint, push_decision, signal_status, risk_flags, score_breakdown, do_reason, no_trade_reason,
               expires_at, rule_score, llm_score, final_score, created_at, updated_at
        FROM signal_candidates
        """
        params: tuple[object, ...] = ()
        if symbol:
            query += " WHERE symbol = %s"
            params = (symbol,)
        query += " ORDER BY created_at DESC"
        rows = await self._fetch_all(query, params)
        return [SignalCandidate(**_decimalize_row(row)) for row in rows]

    async def _write_single(self, query: str, payload: object) -> None:
        async with await self._connect() as connection:
            async with connection.cursor() as cursor:
                params = asdict(payload) if hasattr(payload, '__dataclass_fields__') else payload
                await cursor.execute(query, params)
            await connection.commit()

    async def _fetch_latest(self, query: str, params: tuple[object, ...]) -> dict[str, object] | None:
        rows = await self._fetch_all(query, params)
        return rows[0] if rows else None

    async def _fetch_all(self, query: str, params: tuple[object, ...]) -> list[dict[str, object]]:
        async with await self._connect() as connection:
            async with connection.cursor(row_factory=dict_row) as cursor:
                await cursor.execute(query, params)
                rows = await cursor.fetchall()
        return rows

    async def _get_table_columns(self, table_name: str) -> tuple[str, ...]:
        cached = self._table_columns_cache.get(table_name)
        if cached is not None:
            return cached

        rows = await self._fetch_all(
            """
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = %s
            ORDER BY ordinal_position
            """,
            (table_name,),
        )
        columns = tuple(str(row['column_name']) for row in rows)
        self._table_columns_cache[table_name] = columns
        return columns

    async def _get_indicator_snapshot_columns(self) -> tuple[str, ...]:
        table_columns = await self._get_table_columns('indicator_snapshots')
        return _resolve_indicator_snapshot_columns(table_columns)

    async def _get_environment_snapshot_columns(self) -> tuple[str, ...]:
        table_columns = await self._get_table_columns('environment_snapshots')
        return _resolve_environment_snapshot_columns(table_columns)


def _decimalize_row(row: dict[str, object]) -> dict[str, object]:
    converted: dict[str, object] = {}
    decimal_fields = {
        'open',
        'high',
        'low',
        'close',
        'volume',
        'ema7',
        'ema21',
        'ema55',
        'ema100',
        'ema200',
        'atr',
        'volatility_score',
        'trend_slope_score',
        'volume_sma20',
        'relative_volume',
        'recent_high',
        'recent_low',
        'support_zone_low',
        'support_zone_high',
        'resistance_zone_low',
        'resistance_zone_high',
        'distance_to_support',
        'distance_to_resistance',
        'environment_confidence',
        'entry_zone_low',
        'entry_zone_high',
        'stop_loss',
        'take_profit_1',
        'take_profit_2',
        'rr_estimate',
        'rule_score',
        'llm_score',
        'final_score',
        'score_value',
        'max_value',
    }
    for key, value in row.items():
        if key in decimal_fields and value is not None and not isinstance(value, Decimal):
            converted[key] = Decimal(str(value))
        else:
            converted[key] = value
    return converted


def _to_jsonb(value: object) -> Jsonb:
    return Jsonb(_make_json_ready(value), dumps=dumps)


def _make_json_ready(value: object) -> object:
    if isinstance(value, Decimal):
        return str(value)

    if isinstance(value, datetime):
        return value.isoformat()

    if isinstance(value, dict):
        return {str(key): _make_json_ready(item) for key, item in value.items()}

    if isinstance(value, list):
        return [_make_json_ready(item) for item in value]

    if isinstance(value, tuple):
        return [_make_json_ready(item) for item in value]

    return value


def _resolve_indicator_snapshot_columns(table_columns: tuple[str, ...]) -> tuple[str, ...]:
    missing_required = [
        column for column in INDICATOR_SNAPSHOT_REQUIRED_COLUMNS if column not in table_columns
    ]
    if missing_required:
        missing = ', '.join(missing_required)
        raise RuntimeError(f'indicator_snapshots missing required columns: {missing}')

    return tuple(
        column
        for column in (
            *INDICATOR_SNAPSHOT_REQUIRED_COLUMNS,
            *INDICATOR_SNAPSHOT_OPTIONAL_COLUMNS,
        )
        if column in table_columns
    )


def _build_indicator_snapshot_upsert_query(columns: tuple[str, ...]) -> str:
    placeholders = ', '.join(f'%({column})s' for column in columns)
    update_columns = [
        column
        for column in columns
        if column not in {'symbol', 'timeframe', 'snapshot_time'}
    ]
    update_clause = ',\n          '.join(
        f'{column} = EXCLUDED.{column}' for column in update_columns
    )
    column_sql = ', '.join(columns)

    return f"""
        INSERT INTO indicator_snapshots
          ({column_sql})
        VALUES
          ({placeholders})
        ON CONFLICT (symbol, timeframe, snapshot_time)
        DO UPDATE SET
          {update_clause}
        """


def _build_indicator_snapshot_select_query(columns: tuple[str, ...]) -> str:
    column_sql = ', '.join(columns)
    return f"""
            SELECT {column_sql}
            FROM indicator_snapshots
            WHERE symbol = %s AND timeframe = %s
            ORDER BY snapshot_time DESC
            LIMIT 1
            """


def _indicator_snapshot_payload(
    snapshot: IndicatorSnapshot,
    columns: tuple[str, ...],
) -> dict[str, object]:
    raw = asdict(snapshot)
    return {column: raw[column] for column in columns}


def _row_to_indicator_snapshot(row: dict[str, object]) -> IndicatorSnapshot:
    normalized = dict(row)
    for column, default in INDICATOR_SNAPSHOT_OPTIONAL_DEFAULTS.items():
        normalized.setdefault(column, default)
    return IndicatorSnapshot(**_decimalize_row(normalized))


def _resolve_environment_snapshot_columns(table_columns: tuple[str, ...]) -> tuple[str, ...]:
    missing_required = [
        column for column in ENVIRONMENT_SNAPSHOT_REQUIRED_COLUMNS if column not in table_columns
    ]
    if missing_required:
        missing = ', '.join(missing_required)
        raise RuntimeError(f'environment_snapshots missing required columns: {missing}')

    return tuple(
        column
        for column in (
            *ENVIRONMENT_SNAPSHOT_REQUIRED_COLUMNS,
            *ENVIRONMENT_SNAPSHOT_OPTIONAL_COLUMNS,
        )
        if column in table_columns
    )


def _build_environment_snapshot_upsert_query(columns: tuple[str, ...]) -> str:
    placeholders = ', '.join(f'%({column})s' for column in columns)
    update_columns = [
        column for column in columns if column not in {'symbol', 'snapshot_time'}
    ]
    update_clause = ',\n          '.join(
        f'{column} = EXCLUDED.{column}' for column in update_columns
    )
    column_sql = ', '.join(columns)

    return f"""
        INSERT INTO environment_snapshots
          ({column_sql})
        VALUES
          ({placeholders})
        ON CONFLICT (symbol, snapshot_time)
        DO UPDATE SET
          {update_clause}
        """


def _build_environment_snapshot_select_query(columns: tuple[str, ...]) -> str:
    column_sql = ', '.join(columns)
    return f"""
            SELECT {column_sql}
            FROM environment_snapshots
            WHERE symbol = %s
            ORDER BY snapshot_time DESC
            LIMIT 1
            """


def _environment_snapshot_payload(
    snapshot: EnvironmentSnapshot,
    columns: tuple[str, ...],
) -> dict[str, object]:
    raw = asdict(snapshot)
    return {column: raw[column] for column in columns}


def _infer_alignment_confidence(row: dict[str, object]) -> str:
    environment_confidence = row.get('environment_confidence')
    if environment_confidence is not None:
        confidence_value = (
            environment_confidence
            if isinstance(environment_confidence, Decimal)
            else Decimal(str(environment_confidence))
        )
        if confidence_value >= Decimal('75'):
            return 'high'
        if confidence_value >= Decimal('55'):
            return 'medium'
        if confidence_value >= Decimal('35'):
            return 'low'

    alignment_status = str(row.get('alignment_status') or '')
    if alignment_status in {'fully_aligned', 'mostly_aligned'}:
        return 'high'
    if alignment_status == 'partially_aligned':
        return 'medium'
    if alignment_status == 'weakly_aligned':
        return 'low'
    return 'none'


def _row_to_environment_snapshot(row: dict[str, object]) -> EnvironmentSnapshot:
    normalized = dict(row)
    normalized.setdefault(
        'alignment_confidence',
        _infer_alignment_confidence(normalized),
    )
    return EnvironmentSnapshot(**_decimalize_row(normalized))
