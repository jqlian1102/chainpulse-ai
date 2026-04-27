import asyncio
from datetime import UTC, datetime
from decimal import Decimal

import httpx

from src.binance_client import BinanceKlineClient
from src.repository import InMemoryAnalysisRepository
from src.services.history_sync import HistorySyncService


def test_history_sync_normalizes_and_upserts_remote_klines() -> None:
    async def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.params['symbol'] == 'BTCUSDT'
        assert request.url.params['interval'] == '15m'
        return httpx.Response(
            200,
            json=[
                [
                    1775606400000,
                    '84000.0',
                    '84020.0',
                    '83990.0',
                    '84010.0',
                    '1200.5',
                ],
                [
                    1775607300000,
                    '84010.0',
                    '84045.0',
                    '84000.0',
                    '84040.0',
                    '1305.2',
                ],
            ],
        )

    async def scenario() -> None:
        transport = httpx.MockTransport(handler)
        client = BinanceKlineClient(
            base_url='https://fapi.binance.com',
            http_client=httpx.AsyncClient(transport=transport),
        )
        repository = InMemoryAnalysisRepository()
        service = HistorySyncService(repository=repository, client=client)

        summary = await service.sync(
            symbols=['BTCUSDT'],
            timeframes=['15m'],
            limit=2,
        )

        candles = await repository.get_recent_candles('BTCUSDT', '15m', 10)

        assert summary['BTCUSDT:15m']['inserted'] == 2
        assert candles[-1].candle_time == datetime(2026, 4, 8, 0, 15, tzinfo=UTC)
        assert candles[-1].close == Decimal('84040.0')

        await client.aclose()

    asyncio.run(scenario())


def test_history_sync_raises_runtime_error_when_remote_fetch_fails() -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(451, json={'code': -1, 'msg': 'service unavailable'})

    async def scenario() -> None:
        transport = httpx.MockTransport(handler)
        client = BinanceKlineClient(
            base_url='https://fapi.binance.com',
            http_client=httpx.AsyncClient(transport=transport),
        )
        repository = InMemoryAnalysisRepository()
        service = HistorySyncService(repository=repository, client=client)

        try:
            await service.sync(
                symbols=['BTCUSDT'],
                timeframes=['15m'],
                limit=2,
            )
        except RuntimeError as error:
            assert str(error) == 'history sync failed for BTCUSDT:15m'
        else:
            raise AssertionError('expected history sync to fail')
        finally:
            await client.aclose()

    asyncio.run(scenario())
