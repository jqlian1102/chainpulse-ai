import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from functools import lru_cache

from fastapi import Depends, FastAPI

from src.binance_client import BinanceKlineClient
from src.config import get_settings
from src.models import AnalyzeCommand
from src.repository import PostgresAnalysisRepository
from src.runtime_state import DataSourceRuntimeState
from src.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    EnvironmentSnapshotResponse,
    IndicatorSnapshotResponse,
    InternalEnvelope,
    InternalRequestBase,
    SignalDetectResponse,
    SignalScoreResponse,
    StructureSnapshotResponse,
)
from src.services.fallback_polling import RestPollingFallbackService
from src.services.history_sync import HistorySyncService
from src.services.pipeline import AnalysisPipelineService
from src.services.auto_backfill import AutoBackfillService
from src.services.realtime_scheduler import RealtimeAnalysisScheduler
from src.ws_client import BinanceWsClient

logger = logging.getLogger(__name__)


def build_pipeline_service() -> AnalysisPipelineService:
    settings = get_settings()
    repository = PostgresAnalysisRepository(settings.database_url)
    client = BinanceKlineClient(base_url=settings.binance_rest_base_url)
    history_sync_service = HistorySyncService(repository=repository, client=client)
    return AnalysisPipelineService(
        repository=repository,
        history_sync_service=history_sync_service,
    )


def get_pipeline_service() -> AnalysisPipelineService:
    return build_pipeline_service()


@lru_cache
def get_data_source_runtime() -> DataSourceRuntimeState:
    settings = get_settings()
    return DataSourceRuntimeState(
        idle_seconds=settings.analysis_ws_idle_seconds,
        pause_seconds=settings.analysis_ws_pause_seconds,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):  # type: ignore[no-untyped-def]
    settings = get_settings()
    runtime_state = get_data_source_runtime()
    runtime_state.reset()
    if not settings.analysis_enable_ws:
        yield
        return

    repository = PostgresAnalysisRepository(settings.database_url)
    rest_client = BinanceKlineClient(base_url=settings.binance_rest_base_url)
    history_sync_service = HistorySyncService(repository=repository, client=rest_client)
    pipeline_service = AnalysisPipelineService(
        repository=repository,
        history_sync_service=history_sync_service,
    )
    scheduler = RealtimeAnalysisScheduler(
        repository=repository,
        pipeline_service=pipeline_service,
        history_sync_service=history_sync_service,
        runtime_state=runtime_state,
        gap_backfill_limit=settings.analysis_gap_backfill_limit,
    )
    ws_client = BinanceWsClient(
        base_url=settings.binance_ws_base_url,
        symbols=settings.analysis_symbols,
        timeframes=settings.analysis_timeframes,
        on_event=scheduler.handle_event,
        runtime_state=runtime_state,
    )
    fallback_service = RestPollingFallbackService(
        runtime_state=runtime_state,
        client=rest_client,
        symbols=settings.analysis_symbols,
        timeframes=settings.analysis_timeframes,
        on_event=scheduler.handle_event,
        poll_interval_seconds=settings.analysis_rest_poll_interval_seconds,
    )
    auto_backfill = AutoBackfillService(
        repository=repository,
        history_sync_service=history_sync_service,
        runtime_state=runtime_state,
        symbols=settings.analysis_symbols,
        timeframes=settings.analysis_timeframes,
        check_interval_seconds=settings.analysis_backfill_check_seconds,
    )
    ws_task = asyncio.create_task(ws_client.run_forever())
    fallback_task = asyncio.create_task(fallback_service.run_forever())
    backfill_startup_task = asyncio.create_task(auto_backfill.run_startup())
    backfill_task = asyncio.create_task(auto_backfill.run_forever())
    app.state.ws_client = ws_client
    app.state.ws_task = ws_task
    app.state.fallback_service = fallback_service
    app.state.fallback_task = fallback_task
    app.state.auto_backfill = auto_backfill
    app.state.backfill_task = backfill_task
    app.state.backfill_startup_task = backfill_startup_task

    try:
        yield
    finally:
        await fallback_service.aclose()
        await auto_backfill.aclose()
        await ws_client.aclose()
        fallback_task.cancel()
        ws_task.cancel()
        backfill_task.cancel()
        backfill_startup_task.cancel()
        with suppress(asyncio.CancelledError):
            await fallback_task
        with suppress(asyncio.CancelledError):
            await ws_task
        with suppress(asyncio.CancelledError):
            await backfill_task
        with suppress(asyncio.CancelledError):
            await backfill_startup_task
        await rest_client.aclose()


app = FastAPI(title='ChainPulse AI Analysis', version='0.1.0', lifespan=lifespan)


@app.get('/health')
async def health() -> dict[str, object]:
    runtime_state = get_data_source_runtime()
    return {
        'status': 'ok',
        'data': {
            'service': 'analysis',
            'stage': 'phase1_starter',
            'data_source': runtime_state.snapshot(),
        },
    }


@app.post('/internal/analyze', response_model=InternalEnvelope)
async def analyze(
    payload: AnalyzeRequest,
    pipeline_service: AnalysisPipelineService = Depends(get_pipeline_service),
) -> InternalEnvelope:
    try:
        result = await pipeline_service.analyze(
            AnalyzeCommand(
                symbol=payload.symbol,
                timeframe=payload.timeframe,
                trigger=payload.trigger,
                sync_history=payload.sync_history,
                history_limit=payload.history_limit,
                timeframes=payload.timeframes,
            )
        )
        return InternalEnvelope(data=_to_analyze_response(result))
    except Exception as error:
        # Return a structured payload so local debugging never gets stuck on a
        # bare "Internal Server Error" page without the actual failure reason.
        logger.exception(
            'analysis pipeline failed for %s:%s',
            payload.symbol,
            payload.timeframe,
        )
        return InternalEnvelope(
            status='error',
            data={
                'symbol': payload.symbol,
                'timeframe': payload.timeframe,
                'trigger': payload.trigger,
                'pipeline_stage': 'internal_error',
                'accepted': False,
                'error': {
                    'type': type(error).__name__,
                    'message': str(error),
                },
            },
        )


@app.post('/internal/indicators', response_model=InternalEnvelope)
async def indicators(
    payload: InternalRequestBase,
    pipeline_service: AnalysisPipelineService = Depends(get_pipeline_service),
) -> InternalEnvelope:
    snapshot = await pipeline_service.run_indicators(payload.symbol, payload.timeframe or '15m')
    return InternalEnvelope(data=IndicatorSnapshotResponse.model_validate(snapshot, from_attributes=True))


@app.post('/internal/structure', response_model=InternalEnvelope)
async def structure(
    payload: InternalRequestBase,
    pipeline_service: AnalysisPipelineService = Depends(get_pipeline_service),
) -> InternalEnvelope:
    snapshot = await pipeline_service.run_structure(payload.symbol, payload.timeframe or '15m')
    return InternalEnvelope(data=StructureSnapshotResponse.model_validate(snapshot, from_attributes=True))


@app.post('/internal/environment', response_model=InternalEnvelope)
async def environment(
    payload: InternalRequestBase,
    pipeline_service: AnalysisPipelineService = Depends(get_pipeline_service),
) -> InternalEnvelope:
    snapshot = await pipeline_service.run_environment(payload.symbol)
    return InternalEnvelope(data=EnvironmentSnapshotResponse.model_validate(snapshot, from_attributes=True))


@app.post('/internal/signal/detect', response_model=InternalEnvelope)
async def detect_signal(
    payload: InternalRequestBase,
    pipeline_service: AnalysisPipelineService = Depends(get_pipeline_service),
) -> InternalEnvelope:
    candidate = await pipeline_service.run_signal_detect(payload.symbol)
    return InternalEnvelope(data=SignalDetectResponse.model_validate(candidate, from_attributes=True))


@app.post('/internal/signal/score', response_model=InternalEnvelope)
async def score_signal(
    payload: InternalRequestBase,
    pipeline_service: AnalysisPipelineService = Depends(get_pipeline_service),
) -> InternalEnvelope:
    score = await pipeline_service.run_signal_score(payload.symbol)
    return InternalEnvelope(data=SignalScoreResponse.model_validate(score, from_attributes=True))


def _to_analyze_response(result) -> AnalyzeResponse:  # type: ignore[no-untyped-def]
    return AnalyzeResponse(
        symbol=result.symbol,
        timeframe=result.timeframe,
        trigger=result.trigger,
        pipeline_stage=result.pipeline_stage,
        accepted=result.accepted,
        history_sync=result.history_sync,
        indicator_snapshot=(
            IndicatorSnapshotResponse.model_validate(result.indicator_snapshot, from_attributes=True)
            if result.indicator_snapshot
            else None
        ),
        structure_snapshot=(
            StructureSnapshotResponse.model_validate(result.structure_snapshot, from_attributes=True)
            if result.structure_snapshot
            else None
        ),
        environment_snapshot=(
            EnvironmentSnapshotResponse.model_validate(result.environment_snapshot, from_attributes=True)
            if result.environment_snapshot
            else None
        ),
        candidate=(
            SignalDetectResponse.model_validate(result.candidate, from_attributes=True)
            if result.candidate
            else None
        ),
        score=(
            SignalScoreResponse.model_validate(result.score, from_attributes=True)
            if result.score
            else None
        ),
    )
