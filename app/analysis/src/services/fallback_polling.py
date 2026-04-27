from __future__ import annotations

import asyncio
from typing import Awaitable, Callable

from src.runtime_state import DataSourceRuntimeState
from src.ws_client import BinanceWsKlineEvent


class RestPollingFallbackService:
    def __init__(
        self,
        *,
        runtime_state: DataSourceRuntimeState,
        client,
        symbols: list[str],
        timeframes: list[str],
        on_event: Callable[[BinanceWsKlineEvent], Awaitable[None]],
        poll_interval_seconds: int,
    ) -> None:
        self.runtime_state = runtime_state
        self.client = client
        self.symbols = symbols
        self.timeframes = timeframes
        self.on_event = on_event
        self.poll_interval_seconds = poll_interval_seconds
        self._running = True

    async def run_forever(self) -> None:
        while self._running:
            await asyncio.sleep(self.poll_interval_seconds)
            self.runtime_state.refresh()

            if not self.runtime_state.should_use_rest_fallback():
                continue

            await self.poll_once()

    async def poll_once(self) -> None:
        for symbol in self.symbols:
            for timeframe in self.timeframes:
                stream_key = f'{symbol}:{timeframe}'

                try:
                    candles = await self.client.fetch_closed_klines(symbol, timeframe, 1)
                except Exception as error:
                    self.runtime_state.mark_incomplete(stream_key)
                    self.runtime_state.mark_rest_error(f'{stream_key}: {error}')
                    continue

                if not candles:
                    continue

                latest = candles[-1]
                self.runtime_state.clear_incomplete(stream_key)
                self.runtime_state.mark_rest_poll_success(latest.candle_time)
                await self.on_event(
                    BinanceWsKlineEvent(
                        symbol=latest.symbol,
                        timeframe=latest.timeframe,
                        candle_time=latest.candle_time,
                        open=latest.open,
                        high=latest.high,
                        low=latest.low,
                        close=latest.close,
                        volume=latest.volume,
                        closed=True,
                    )
                )

    async def aclose(self) -> None:
        self._running = False
