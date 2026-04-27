from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field


class InternalRequestBase(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=32)
    timeframe: str | None = Field(default=None, min_length=2, max_length=8)


class AnalyzeRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=32)
    timeframe: str = Field(..., min_length=2, max_length=8)
    trigger: str = Field(default='manual', min_length=1, max_length=32)
    sync_history: bool = False
    history_limit: int = Field(default=500, ge=1, le=500)
    timeframes: list[str] | None = None


class IndicatorSnapshotResponse(BaseModel):
    symbol: str
    timeframe: str
    snapshot_time: Any
    ema7: Decimal
    ema21: Decimal
    ema55: Decimal
    ema100: Decimal
    ema200: Decimal
    atr: Decimal
    volatility_score: Decimal
    trend_slope_score: Decimal
    volume_sma20: Decimal
    relative_volume: Decimal
    volume_trend: str


class StructureSnapshotResponse(BaseModel):
    symbol: str
    timeframe: str
    snapshot_time: Any
    structure_label: str
    recent_high: Decimal
    recent_low: Decimal
    breakout_status: str
    fake_break_status: str
    structure_health: str
    support_zone_low: Decimal
    support_zone_high: Decimal
    resistance_zone_low: Decimal
    resistance_zone_high: Decimal
    distance_to_support: Decimal
    distance_to_resistance: Decimal


class EnvironmentSnapshotResponse(BaseModel):
    symbol: str
    snapshot_time: Any
    environment_label: str
    environment_confidence: Decimal
    strategy_bias: str
    trade_permission: bool
    no_trade_reason: str | None
    context_4h: str
    context_1h: str
    context_15m: str
    context_5m: str
    alignment_status: str
    alignment_confidence: str
    risk_level: str


class SignalDetectResponse(BaseModel):
    signal_uuid: str
    symbol: str
    setup_type: str
    direction: str
    environment_label: str | None
    context_4h: str | None
    context_1h: str | None
    context_15m: str | None
    context_5m: str | None
    alignment_status: str | None
    trigger_status: str | None
    invalidation_status: str | None
    entry_zone_low: Decimal
    entry_zone_high: Decimal
    stop_loss: Decimal
    take_profit_1: Decimal
    take_profit_2: Decimal
    rr_estimate: Decimal
    confidence_level: str
    position_hint: str
    push_decision: bool
    signal_status: str
    risk_flags: list[str]
    score_breakdown: dict[str, Decimal]
    do_reason: str | None
    no_trade_reason: str | None
    expires_at: Any


class SignalScoreResponse(BaseModel):
    signal_uuid: str
    symbol: str
    timeframe: str
    rule_score: Decimal
    llm_score: Decimal | None
    final_score: Decimal
    position_hint: str
    signal_status: str
    score_breakdown: dict[str, Decimal]


class AnalyzeResponse(BaseModel):
    symbol: str
    timeframe: str
    trigger: str
    pipeline_stage: str
    accepted: bool
    history_sync: dict[str, dict[str, Any]] | None = None
    error: dict[str, Any] | None = None
    indicator_snapshot: IndicatorSnapshotResponse | None = None
    structure_snapshot: StructureSnapshotResponse | None = None
    environment_snapshot: EnvironmentSnapshotResponse | None = None
    candidate: SignalDetectResponse | None = None
    score: SignalScoreResponse | None = None


class InternalEnvelope(BaseModel):
    status: str = 'ok'
    data: (
        AnalyzeResponse
        | IndicatorSnapshotResponse
        | StructureSnapshotResponse
        | EnvironmentSnapshotResponse
        | SignalDetectResponse
        | SignalScoreResponse
        | dict[str, Any]
    )
