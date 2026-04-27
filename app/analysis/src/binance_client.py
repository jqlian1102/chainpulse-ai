from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

import httpx

from src.models import Candle


class BinanceKlineClient:
    def __init__(
        self,
        base_url: str = 'https://fapi.binance.com',
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.base_url = base_url.rstrip('/')
        self.http_client = http_client or httpx.AsyncClient(base_url=self.base_url, timeout=10.0)

    async def fetch_klines(self, symbol: str, timeframe: str, limit: int) -> list[Candle]:
        payload = await self._fetch_payload(symbol=symbol, timeframe=timeframe, limit=limit)
        return [self._normalize_row(symbol, timeframe, row) for row in payload]

    async def fetch_closed_klines(self, symbol: str, timeframe: str, limit: int) -> list[Candle]:
        payload = await self._fetch_payload(symbol=symbol, timeframe=timeframe, limit=limit + 1)
        closed_rows = payload[:-1] if len(payload) > 1 else payload
        return [self._normalize_row(symbol, timeframe, row) for row in closed_rows[-limit:]]

    async def aclose(self) -> None:
        await self.http_client.aclose()

    async def _fetch_payload(self, symbol: str, timeframe: str, limit: int) -> list[list[object]]:
        response = await self.http_client.get(
            f'{self.base_url}/fapi/v1/klines',
            params={
                'symbol': symbol,
                'interval': timeframe,
                'limit': limit,
            },
        )
        response.raise_for_status()
        payload = response.json()
        assert isinstance(payload, list)
        return payload

    def _normalize_row(self, symbol: str, timeframe: str, row: list[object]) -> Candle:
        return Candle(
            symbol=symbol,
            timeframe=timeframe,
            candle_time=datetime.fromtimestamp(int(row[0]) / 1000, tz=UTC),
            open=Decimal(str(row[1])),
            high=Decimal(str(row[2])),
            low=Decimal(str(row[3])),
            close=Decimal(str(row[4])),
            volume=Decimal(str(row[5])),
            source='binance',
        )
