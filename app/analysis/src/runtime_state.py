from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime


@dataclass(slots=True)
class DataSourceRuntimeState:
    idle_seconds: int = 60
    pause_seconds: int = 300
    ws_connected: bool = False
    last_ws_data_time: datetime | None = None
    last_market_data_time: datetime | None = None
    last_rest_poll_time: datetime | None = None
    reconnect_count: int = 0
    mode: str = 'ws'
    status: str = 'disconnected'
    paused_signal_generation: bool = False
    incomplete_streams: set[str] = field(default_factory=set)
    last_ws_error: str | None = None
    last_ws_error_time: datetime | None = None
    last_rest_error: str | None = None
    last_rest_error_time: datetime | None = None
    last_backfill_reason: str | None = None
    last_backfill_time: datetime | None = None
    last_backfill_symbol: str | None = None
    last_backfill_timeframe: str | None = None
    last_backfill_missing: int | None = None
    last_backfill_limit: int | None = None

    def reset(self) -> None:
        self.ws_connected = False
        self.last_ws_data_time = None
        self.last_market_data_time = None
        self.last_rest_poll_time = None
        self.reconnect_count = 0
        self.mode = 'ws'
        self.status = 'disconnected'
        self.paused_signal_generation = False
        self.incomplete_streams.clear()
        self.last_ws_error = None
        self.last_ws_error_time = None
        self.last_rest_error = None
        self.last_rest_error_time = None
        self.last_backfill_reason = None
        self.last_backfill_time = None
        self.last_backfill_symbol = None
        self.last_backfill_timeframe = None
        self.last_backfill_missing = None
        self.last_backfill_limit = None

    def mark_ws_connected(self) -> None:
        self.ws_connected = True
        self.last_ws_error = None
        self.last_ws_error_time = None

    def mark_ws_disconnected(self) -> None:
        self.ws_connected = False

    def mark_reconnect(self) -> None:
        self.reconnect_count += 1

    def mark_ws_message_received(
        self,
        event_time: datetime,
        *,
        received_at: datetime | None = None,
    ) -> None:
        received = received_at or datetime.now(UTC)
        self.last_ws_data_time = received
        # 不同周期的 WS 消息会交错到达，旧周期（如 4h）的 kline 起始时间不能覆盖较新的行情时间。
        if self.last_market_data_time is None or event_time > self.last_market_data_time:
            self.last_market_data_time = event_time
        self.mode = 'ws'
        self.status = 'normal'
        self.paused_signal_generation = False

    def mark_rest_poll_success(self, candle_time: datetime) -> None:
        self.last_rest_poll_time = datetime.now(UTC)
        if self.last_market_data_time is None or candle_time > self.last_market_data_time:
            self.last_market_data_time = candle_time
        self.mode = 'rest_polling'
        self.status = 'delayed'
        self.paused_signal_generation = False
        self.last_rest_error = None
        self.last_rest_error_time = None

    def mark_incomplete(self, stream_key: str) -> None:
        self.incomplete_streams.add(stream_key)

    def clear_incomplete(self, stream_key: str) -> None:
        self.incomplete_streams.discard(stream_key)

    def mark_ws_error(self, message: str, *, occurred_at: datetime | None = None) -> None:
        self.last_ws_error = message
        self.last_ws_error_time = occurred_at or datetime.now(UTC)

    def mark_rest_error(self, message: str, *, occurred_at: datetime | None = None) -> None:
        self.last_rest_error = message
        self.last_rest_error_time = occurred_at or datetime.now(UTC)

    def mark_backfill_triggered(
        self,
        *,
        reason: str,
        symbol: str,
        timeframe: str,
        missing: int,
        limit: int,
        occurred_at: datetime | None = None,
    ) -> None:
        self.last_backfill_reason = reason
        self.last_backfill_symbol = symbol
        self.last_backfill_timeframe = timeframe
        self.last_backfill_missing = missing
        self.last_backfill_limit = limit
        self.last_backfill_time = occurred_at or datetime.now(UTC)

    def should_use_rest_fallback(self, now: datetime | None = None) -> bool:
        current = now or datetime.now(UTC)

        if self.last_ws_data_time is None:
            return not self.ws_connected

        return (current - self.last_ws_data_time).total_seconds() > self.idle_seconds

    def refresh(self, now: datetime | None = None) -> None:
        current = now or datetime.now(UTC)

        if self.last_market_data_time is None:
            self.status = 'disconnected'
            self.paused_signal_generation = True
            self.mode = 'rest_polling' if not self.ws_connected else 'ws'
            return

        age_seconds = (current - self.last_market_data_time).total_seconds()

        if age_seconds <= self.idle_seconds:
            self.status = 'normal'
            self.paused_signal_generation = False
            if self.last_rest_poll_time and self.should_use_rest_fallback(current):
                self.mode = 'rest_polling'
            else:
                self.mode = 'ws'
            return

        if age_seconds <= self.pause_seconds:
            self.status = 'delayed'
            self.paused_signal_generation = False
            self.mode = 'rest_polling'
            return

        self.status = 'disconnected'
        self.paused_signal_generation = True
        self.mode = 'rest_polling'

    def snapshot(self, now: datetime | None = None) -> dict[str, object]:
        self.refresh(now=now)
        return {
            'status': self.status,
            'mode': self.mode,
            'ws_connected': self.ws_connected,
            'last_ws_data_time': self._isoformat(self.last_ws_data_time),
            'last_market_data_time': self._isoformat(self.last_market_data_time),
            'last_rest_poll_time': self._isoformat(self.last_rest_poll_time),
            'reconnect_count': self.reconnect_count,
            'paused_signal_generation': self.paused_signal_generation,
            'incomplete_streams': sorted(self.incomplete_streams),
            'last_ws_error': self.last_ws_error,
            'last_ws_error_time': self._isoformat(self.last_ws_error_time),
            'last_rest_error': self.last_rest_error,
            'last_rest_error_time': self._isoformat(self.last_rest_error_time),
            'last_backfill_reason': self.last_backfill_reason,
            'last_backfill_time': self._isoformat(self.last_backfill_time),
            'last_backfill_symbol': self.last_backfill_symbol,
            'last_backfill_timeframe': self.last_backfill_timeframe,
            'last_backfill_missing': self.last_backfill_missing,
            'last_backfill_limit': self.last_backfill_limit,
        }

    def _isoformat(self, value: datetime | None) -> str | None:
        return value.isoformat() if value else None
