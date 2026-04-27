from __future__ import annotations

from src.binance_client import BinanceKlineClient
from src.repository import AnalysisRepository


class HistorySyncService:
    def __init__(
        self,
        repository: AnalysisRepository,
        client: BinanceKlineClient,
    ) -> None:
        self.repository = repository
        self.client = client

    async def sync(
        self,
        symbols: list[str],
        timeframes: list[str],
        limit: int,
    ) -> dict[str, dict[str, object]]:
        summary: dict[str, dict[str, object]] = {}

        for symbol in symbols:
            for timeframe in timeframes:
                try:
                    candles = await self.client.fetch_klines(
                        symbol=symbol,
                        timeframe=timeframe,
                        limit=limit,
                    )
                except Exception as error:
                    raise RuntimeError(
                        f'history sync failed for {symbol}:{timeframe}'
                    ) from error
                inserted = await self.repository.upsert_candles(candles)
                latest_time = candles[-1].candle_time.isoformat() if candles else None
                summary[f'{symbol}:{timeframe}'] = {
                    'inserted': inserted,
                    'latest_candle_time': latest_time,
                }

        return summary

    async def sync_symbol_timeframe(self, symbol: str, timeframe: str, limit: int) -> dict[str, object]:
        try:
            candles = await self.client.fetch_klines(symbol=symbol, timeframe=timeframe, limit=limit)
        except Exception as error:
            raise RuntimeError(f'history sync failed for {symbol}:{timeframe}') from error
        inserted = await self.repository.upsert_candles(candles)
        latest_time = candles[-1].candle_time.isoformat() if candles else None
        return {
            'inserted': inserted,
            'latest_candle_time': latest_time,
        }
