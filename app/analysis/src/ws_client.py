from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from typing import Awaitable, Callable

from src.runtime_state import DataSourceRuntimeState


@dataclass(slots=True)
class BinanceWsKlineEvent:
    symbol: str
    timeframe: str
    candle_time: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: Decimal
    closed: bool
    event_time: datetime | None = None


class BinanceWsKlineMessageParser:
    def parse_message(self, payload: dict[str, object]) -> BinanceWsKlineEvent:
        data = payload['data']
        assert isinstance(data, dict)
        kline = data['k']
        assert isinstance(kline, dict)
        event_time_ms = data.get('E')
        event_time = (
            datetime.fromtimestamp(int(event_time_ms) / 1000, tz=UTC)
            if isinstance(event_time_ms, int | float)
            else None
        )

        return BinanceWsKlineEvent(
            symbol=str(kline['s']),
            timeframe=str(kline['i']),
            candle_time=datetime.fromtimestamp(int(kline['t']) / 1000, tz=UTC),
            open=Decimal(str(kline['o'])),
            high=Decimal(str(kline['h'])),
            low=Decimal(str(kline['l'])),
            close=Decimal(str(kline['c'])),
            volume=Decimal(str(kline['v'])),
            closed=bool(kline['x']),
            event_time=event_time,
        )


class BinanceWsClient:
    def __init__(
        self,
        base_url: str,
        symbols: list[str],
        timeframes: list[str],
        on_event: Callable[[BinanceWsKlineEvent], Awaitable[None]],
        parser: BinanceWsKlineMessageParser | None = None,
        runtime_state: DataSourceRuntimeState | None = None,
    ) -> None:
        self.base_url = base_url.rstrip('/')
        self.symbols = symbols
        self.timeframes = timeframes
        self.on_event = on_event
        self.parser = parser or BinanceWsKlineMessageParser()
        self._running = True
        self.runtime_state = runtime_state

    def build_stream_url(self) -> str:
        streams = '/'.join(
            f'{symbol.lower()}@kline_{timeframe}'
            for symbol in self.symbols
            for timeframe in self.timeframes
        )
        return f'{self.base_url}/stream?streams={streams}'

    async def run_forever(self) -> None:
        import websockets

        retry_delay = 1

        while self._running:
            try:
                async with websockets.connect(
                    self.build_stream_url(),
                    ping_interval=20,
                    proxy=None,
                ) as websocket:
                    if self.runtime_state:
                        self.runtime_state.mark_ws_connected()
                    retry_delay = 1
                    async for raw_message in websocket:
                        payload = json.loads(raw_message)
                        event = self.parser.parse_message(payload)
                        if self.runtime_state:
                            self.runtime_state.mark_ws_message_received(
                                event.event_time or event.candle_time,
                                received_at=datetime.now(UTC),
                            )
                        await self.on_event(event)
            except asyncio.CancelledError:
                raise
            except Exception as error:
                if self.runtime_state:
                    self.runtime_state.mark_ws_disconnected()
                    self.runtime_state.mark_reconnect()
                    self.runtime_state.mark_ws_error(str(error))
                await asyncio.sleep(retry_delay)
                retry_delay = min(retry_delay * 2, 30)

    async def aclose(self) -> None:
        self._running = False
        if self.runtime_state:
            self.runtime_state.mark_ws_disconnected()
