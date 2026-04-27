import asyncio
from datetime import UTC, datetime

import httpx
from fastapi.testclient import TestClient

from src.api import app, get_pipeline_service
from src.models import Candle
from src.repository import InMemoryAnalysisRepository
from src.services.history_sync import HistorySyncService
from src.services.pipeline import AnalysisPipelineService


def test_health_returns_service_status() -> None:
    client = TestClient(app)
    response = client.get('/health')

    assert response.status_code == 200
    payload = response.json()

    assert payload['status'] == 'ok'
    assert payload['data']['service'] == 'analysis'
    assert payload['data']['stage'] == 'phase1_starter'
    assert 'data_source' in payload['data']


def test_indicators_endpoint_returns_computed_snapshot(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    repository = InMemoryAnalysisRepository()
    _prime_repository(repository, multi_timeframe_candles)
    pipeline = AnalysisPipelineService(repository=repository)

    app.dependency_overrides[get_pipeline_service] = lambda: pipeline
    client = TestClient(app)

    response = client.post(
        '/internal/indicators',
        json={'symbol': 'BTCUSDT', 'timeframe': '1h'},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()

    assert payload['status'] == 'ok'
    assert payload['data']['symbol'] == 'BTCUSDT'
    assert payload['data']['timeframe'] == '1h'
    assert payload['data']['ema7'] is not None
    assert payload['data']['trend_slope_score'] is not None


def test_analyze_endpoint_runs_real_pipeline_and_returns_score(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    repository = InMemoryAnalysisRepository()
    _prime_repository(repository, multi_timeframe_candles)
    pipeline = AnalysisPipelineService(repository=repository)

    app.dependency_overrides[get_pipeline_service] = lambda: pipeline
    client = TestClient(app)

    response = client.post(
        '/internal/analyze',
        json={'symbol': 'BTCUSDT', 'timeframe': '15m', 'trigger': 'manual'},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()['data']

    assert payload['accepted'] is True
    assert payload['pipeline_stage'] == 'completed'
    assert payload['candidate']['setup_type'] == 'trend_pullback'
    assert float(payload['score']['rule_score']) >= 65


def test_analyze_endpoint_can_sync_history_before_pipeline() -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json=[
                [1775606400000, '84000.0', '84020.0', '83990.0', '84010.0', '1200.5'],
                [1775607300000, '84010.0', '84045.0', '84000.0', '84040.0', '1305.2'],
                [1775608200000, '84040.0', '84075.0', '84030.0', '84072.0', '1401.1'],
                [1775609100000, '84072.0', '84105.0', '84060.0', '84100.0', '1433.8'],
                [1775610000000, '84100.0', '84135.0', '84088.0', '84128.0', '1490.4'],
                [1775610900000, '84128.0', '84158.0', '84110.0', '84152.0', '1504.0'],
                [1775611800000, '84152.0', '84190.0', '84140.0', '84184.0', '1521.0'],
                [1775612700000, '84184.0', '84218.0', '84170.0', '84210.0', '1532.5'],
                [1775613600000, '84210.0', '84244.0', '84200.0', '84236.0', '1540.5'],
                [1775614500000, '84236.0', '84270.0', '84224.0', '84258.0', '1555.8'],
                [1775615400000, '84258.0', '84294.0', '84240.0', '84286.0', '1561.2'],
                [1775616300000, '84286.0', '84320.0', '84270.0', '84305.0', '1574.8'],
                [1775617200000, '84305.0', '84342.0', '84290.0', '84326.0', '1580.4'],
                [1775618100000, '84326.0', '84358.0', '84312.0', '84345.0', '1591.0'],
                [1775619000000, '84345.0', '84380.0', '84330.0', '84370.0', '1604.3'],
                [1775619900000, '84370.0', '84405.0', '84354.0', '84396.0', '1616.8'],
                [1775620800000, '84396.0', '84428.0', '84380.0', '84418.0', '1621.0'],
                [1775621700000, '84418.0', '84450.0', '84402.0', '84438.0', '1628.1'],
                [1775622600000, '84438.0', '84472.0', '84420.0', '84464.0', '1634.6'],
                [1775623500000, '84464.0', '84498.0', '84446.0', '84490.0', '1648.0'],
                [1775624400000, '84490.0', '84524.0', '84472.0', '84516.0', '1660.2'],
                [1775625300000, '84516.0', '84550.0', '84500.0', '84540.0', '1668.7'],
                [1775626200000, '84540.0', '84576.0', '84526.0', '84566.0', '1679.2'],
                [1775627100000, '84566.0', '84600.0', '84550.0', '84588.0', '1684.4'],
                [1775628000000, '84588.0', '84624.0', '84570.0', '84614.0', '1691.3'],
            ],
        )

    repository = InMemoryAnalysisRepository()
    transport = httpx.MockTransport(handler)
    sync_service = httpx_binance_sync_service(transport, repository)
    pipeline = AnalysisPipelineService(repository=repository, history_sync_service=sync_service)

    app.dependency_overrides[get_pipeline_service] = lambda: pipeline
    client = TestClient(app)

    response = client.post(
        '/internal/analyze',
        json={
            'symbol': 'BTCUSDT',
            'timeframe': '15m',
            'trigger': 'history_sync',
            'sync_history': True,
            'history_limit': 25,
            'timeframes': ['4h', '1h', '15m', '5m'],
        },
    )

    app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()['data']
    assert payload['history_sync']['BTCUSDT:15m']['inserted'] == 25
    assert payload['indicator_snapshot']['symbol'] == 'BTCUSDT'
    assert payload['score']['rule_score'] is not None


def test_analyze_endpoint_returns_ok_without_candidate(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    repository = InMemoryAnalysisRepository()

    async def populate() -> None:
        for _timeframe, raw_candles in multi_timeframe_candles.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

    asyncio.run(populate())
    pipeline = AnalysisPipelineService(repository=repository)
    pipeline.run_signal_detect_all = _raise_no_candidates  # type: ignore[method-assign]

    app.dependency_overrides[get_pipeline_service] = lambda: pipeline
    client = TestClient(app)

    response = client.post(
        '/internal/analyze',
        json={'symbol': 'BTCUSDT', 'timeframe': '15m', 'trigger': 'manual'},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()['data']

    assert payload['accepted'] is True
    assert payload['pipeline_stage'] == 'completed_without_candidate'
    assert payload['candidate'] is None
    assert payload['score'] is None


async def _raise_no_candidate(_symbol: str):
    raise ValueError('no supported model candidate found')


async def _raise_no_candidates(_symbol: str):
    raise ValueError('no supported model candidate found')


def test_analyze_endpoint_returns_structured_history_sync_failure(
    multi_timeframe_candles: dict[str, list[dict[str, object]]],
) -> None:
    repository = InMemoryAnalysisRepository()

    async def populate() -> None:
        for _timeframe, raw_candles in multi_timeframe_candles.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

    asyncio.run(populate())
    pipeline = AnalysisPipelineService(repository=repository)
    pipeline.history_sync_service = _FailingHistorySyncService()  # type: ignore[assignment]

    app.dependency_overrides[get_pipeline_service] = lambda: pipeline
    client = TestClient(app)

    response = client.post(
        '/internal/analyze',
        json={
            'symbol': 'BTCUSDT',
            'timeframe': '15m',
            'trigger': 'manual_backfill',
            'sync_history': True,
            'history_limit': 20,
            'timeframes': ['4h', '1h', '15m', '5m'],
        },
    )

    app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()['data']
    assert payload['accepted'] is False
    assert payload['pipeline_stage'] == 'history_sync_failed'
    assert payload['history_sync']['error']['message'] == 'history sync failed for BTCUSDT:15m'


def test_analyze_endpoint_returns_structured_insufficient_market_data() -> None:
    repository = InMemoryAnalysisRepository()
    pipeline = AnalysisPipelineService(repository=repository)

    app.dependency_overrides[get_pipeline_service] = lambda: pipeline
    client = TestClient(app)

    response = client.post(
        '/internal/analyze',
        json={'symbol': 'BTCUSDT', 'timeframe': '15m', 'trigger': 'manual'},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()['data']
    assert payload['accepted'] is False
    assert payload['pipeline_stage'] == 'insufficient_market_data'
    assert payload['history_sync']['error']['message'] == 'no market candles available for BTCUSDT:4h'


def test_analyze_endpoint_returns_structured_internal_error() -> None:
    class _FailingPipeline:
        async def analyze(self, _command):
            raise RuntimeError('unexpected boom')

    app.dependency_overrides[get_pipeline_service] = lambda: _FailingPipeline()
    client = TestClient(app)

    response = client.post(
        '/internal/analyze',
        json={'symbol': 'BTCUSDT', 'timeframe': '15m', 'trigger': 'manual'},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()
    assert payload['status'] == 'error'
    assert payload['data']['pipeline_stage'] == 'internal_error'
    assert payload['data']['error']['type'] == 'RuntimeError'
    assert payload['data']['error']['message'] == 'unexpected boom'


class _FailingHistorySyncService:
    async def sync(self, symbols: list[str], timeframes: list[str], limit: int):
        raise RuntimeError('history sync failed for BTCUSDT:15m')


def _prime_repository(
    repository: InMemoryAnalysisRepository,
    candles_by_timeframe: dict[str, list[dict[str, object]]],
) -> None:
    async def populate() -> None:
        for timeframe, raw_candles in candles_by_timeframe.items():
            await repository.upsert_candles([Candle(**item) for item in raw_candles])

    asyncio.run(populate())


def httpx_binance_sync_service(
    transport: httpx.MockTransport,
    repository: InMemoryAnalysisRepository,
) -> HistorySyncService:
    from src.binance_client import BinanceKlineClient

    client = BinanceKlineClient(
        base_url='https://fapi.binance.com',
        http_client=httpx.AsyncClient(transport=transport),
    )
    return HistorySyncService(repository=repository, client=client)
