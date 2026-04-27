from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal


@dataclass(slots=True)
class Candle:
    symbol: str
    timeframe: str
    candle_time: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: Decimal
    source: str = 'binance'


@dataclass(slots=True)
class IndicatorSnapshot:
    symbol: str
    timeframe: str
    snapshot_time: datetime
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


@dataclass(slots=True)
class StructureSnapshot:
    symbol: str
    timeframe: str
    snapshot_time: datetime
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


@dataclass(slots=True)
class EnvironmentSnapshot:
    symbol: str
    snapshot_time: datetime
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


@dataclass(slots=True)
class SignalCandidate:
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
    risk_flags: list[str] = field(default_factory=list)
    score_breakdown: dict[str, Decimal] = field(default_factory=dict)
    do_reason: str | None = None
    no_trade_reason: str | None = None
    expires_at: datetime | None = None
    rule_score: Decimal | None = None
    llm_score: Decimal | None = None
    final_score: Decimal | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


@dataclass(slots=True)
class SignalScore:
    signal_uuid: str
    symbol: str
    timeframe: str
    rule_score: Decimal
    llm_score: Decimal | None
    final_score: Decimal
    position_hint: str
    signal_status: str
    score_breakdown: dict[str, Decimal]


@dataclass(slots=True)
class AnalyzeCommand:
    symbol: str
    timeframe: str
    trigger: str
    sync_history: bool = False
    history_limit: int = 500
    timeframes: list[str] | None = None


@dataclass(slots=True)
class AnalyzeResult:
    symbol: str
    timeframe: str
    trigger: str
    pipeline_stage: str
    accepted: bool
    history_sync: dict[str, dict[str, object]] | None = None
    indicator_snapshot: IndicatorSnapshot | None = None
    structure_snapshot: StructureSnapshot | None = None
    environment_snapshot: EnvironmentSnapshot | None = None
    candidate: SignalCandidate | None = None
    score: SignalScore | None = None
