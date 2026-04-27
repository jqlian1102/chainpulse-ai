from __future__ import annotations

from src.calculators.breakout_confirm import detect_breakout_confirm_candidate
from src.calculators.environment import build_environment_snapshot
from src.calculators.fake_break_reversal import detect_fake_break_reversal_candidate
from src.calculators.indicators import calculate_indicator_snapshot
from src.calculators.scoring import (
    score_breakout_confirm_candidate,
    score_fake_break_reversal_candidate,
    score_trend_pullback_candidate,
)
from src.calculators.structure import calculate_structure_snapshot
from src.calculators.trend_pullback import detect_trend_pullback_candidate
from src.models import AnalyzeCommand, AnalyzeResult
from src.repository import AnalysisRepository
from src.services.history_sync import HistorySyncService


class AnalysisPipelineService:
    def __init__(
        self,
        repository: AnalysisRepository,
        history_sync_service: HistorySyncService | None = None,
    ) -> None:
        self.repository = repository
        self.history_sync_service = history_sync_service

    async def run_indicators(self, symbol: str, timeframe: str):
        candles = await self.repository.get_recent_candles(symbol, timeframe, 240)
        if not candles:
            # Keep missing-data failures explicit so internal callers can return a
            # structured response instead of surfacing a raw 500.
            raise RuntimeError(f'no market candles available for {symbol}:{timeframe}')
        snapshot = calculate_indicator_snapshot(symbol=symbol, timeframe=timeframe, candles=candles)
        await self.repository.save_indicator_snapshot(snapshot)
        return snapshot

    async def run_structure(self, symbol: str, timeframe: str):
        candles = await self.repository.get_recent_candles(symbol, timeframe, 240)
        if not candles:
            raise RuntimeError(f'no market candles available for {symbol}:{timeframe}')
        indicators = await self.repository.get_latest_indicator_snapshot(symbol, timeframe)
        if indicators is None:
            indicators = await self.run_indicators(symbol, timeframe)
        snapshot = calculate_structure_snapshot(
            symbol=symbol,
            timeframe=timeframe,
            candles=candles,
            indicator_snapshot=indicators,
        )
        await self.repository.save_structure_snapshot(snapshot)
        return snapshot

    async def run_environment(self, symbol: str):
        indicator_snapshots = {}
        structure_snapshots = {}
        for timeframe in ['4h', '1h', '15m', '5m']:
            indicators = await self.repository.get_latest_indicator_snapshot(symbol, timeframe)
            structure = await self.repository.get_latest_structure_snapshot(symbol, timeframe)
            if indicators is None:
                indicators = await self.run_indicators(symbol, timeframe)
            if structure is None:
                structure = await self.run_structure(symbol, timeframe)
            indicator_snapshots[timeframe] = indicators
            structure_snapshots[timeframe] = structure
        snapshot = build_environment_snapshot(
            symbol=symbol,
            indicator_snapshots=indicator_snapshots,
            structure_snapshots=structure_snapshots,
        )
        await self.repository.save_environment_snapshot(snapshot)
        return snapshot

    async def run_signal_detect(self, symbol: str):
        candidates = await self.run_signal_detect_all(symbol)
        return candidates[0]

    async def run_signal_detect_all(self, symbol: str):
        (
            candles_by_timeframe,
            indicator_snapshots,
            structure_snapshots,
            environment_snapshot,
        ) = await self._prepare_signal_inputs(symbol)
        candidates = self._detect_candidates(
            symbol=symbol,
            candles_by_timeframe=candles_by_timeframe,
            indicator_snapshots=indicator_snapshots,
            structure_snapshots=structure_snapshots,
            environment_snapshot=environment_snapshot,
        )
        for candidate in candidates:
            await self.repository.create_signal_candidate(candidate)
        return candidates

    async def _prepare_signal_inputs(self, symbol: str):
        indicator_snapshots = {}
        structure_snapshots = {}
        candles_by_timeframe = {}
        for timeframe in ['4h', '1h', '15m', '5m']:
            candles_by_timeframe[timeframe] = await self.repository.get_recent_candles(
                symbol,
                timeframe,
                240,
            )
            indicator_snapshots[timeframe] = await self.repository.get_latest_indicator_snapshot(
                symbol,
                timeframe,
            )
            structure_snapshots[timeframe] = await self.repository.get_latest_structure_snapshot(
                symbol,
                timeframe,
            )
            if indicator_snapshots[timeframe] is None:
                indicator_snapshots[timeframe] = await self.run_indicators(symbol, timeframe)
            if structure_snapshots[timeframe] is None:
                structure_snapshots[timeframe] = await self.run_structure(symbol, timeframe)
        environment_snapshot = await self.repository.get_latest_environment_snapshot(symbol)
        if environment_snapshot is None:
            environment_snapshot = await self.run_environment(symbol)
        return (
            candles_by_timeframe,
            indicator_snapshots,
            structure_snapshots,
            environment_snapshot,
        )

    async def run_signal_score(self, symbol: str, candidate=None):
        if candidate is None:
            signals = await self.repository.list_signals(symbol)
            candidate = signals[0]
        environment_snapshot = await self.repository.get_latest_environment_snapshot(symbol)
        indicator_snapshots = {}
        structure_snapshots = {}
        for timeframe in ['4h', '1h', '15m', '5m']:
            indicator_snapshots[timeframe] = await self.repository.get_latest_indicator_snapshot(
                symbol,
                timeframe,
            )
            structure_snapshots[timeframe] = await self.repository.get_latest_structure_snapshot(
                symbol,
                timeframe,
            )
        if candidate.setup_type == 'trend_pullback':
            score = score_trend_pullback_candidate(
                candidate=candidate,
                environment_snapshot=environment_snapshot,
                structure_snapshots=structure_snapshots,
                indicator_snapshots=indicator_snapshots,
            )
        elif candidate.setup_type == 'breakout_confirm':
            score = score_breakout_confirm_candidate(
                candidate=candidate,
                environment_snapshot=environment_snapshot,
                structure_snapshots=structure_snapshots,
                indicator_snapshots=indicator_snapshots,
            )
        elif candidate.setup_type == 'fake_break_reversal':
            score = score_fake_break_reversal_candidate(
                candidate=candidate,
                environment_snapshot=environment_snapshot,
                structure_snapshots=structure_snapshots,
                indicator_snapshots=indicator_snapshots,
            )
        else:
            raise ValueError(f'unsupported setup_type: {candidate.setup_type}')
        await self.repository.save_signal_score(score)
        return score

    async def run_light_refresh(self, symbol: str, timeframe: str) -> None:
        await self.run_indicators(symbol, timeframe)
        await self.run_structure(symbol, timeframe)
        await self.run_environment(symbol)

    async def analyze_on_closed_candle(self, symbol: str, timeframe: str) -> AnalyzeResult:
        if timeframe == '5m':
            await self.run_light_refresh(symbol, timeframe)
            indicator_snapshot = await self.repository.get_latest_indicator_snapshot(
                symbol,
                timeframe,
            )
            structure_snapshot = await self.repository.get_latest_structure_snapshot(
                symbol,
                timeframe,
            )
            environment_snapshot = await self.repository.get_latest_environment_snapshot(symbol)
            return AnalyzeResult(
                symbol=symbol,
                timeframe=timeframe,
                trigger='closed_kline',
                pipeline_stage='light_refresh_completed',
                accepted=True,
                indicator_snapshot=indicator_snapshot,
                structure_snapshot=structure_snapshot,
                environment_snapshot=environment_snapshot,
            )

        return await self.analyze(
            AnalyzeCommand(
                symbol=symbol,
                timeframe=timeframe,
                trigger='closed_kline',
                sync_history=False,
                history_limit=0,
                timeframes=['4h', '1h', '15m', '5m'],
            )
        )

    async def analyze(self, command: AnalyzeCommand) -> AnalyzeResult:
        history_summary = None
        if command.sync_history and self.history_sync_service:
            try:
                history_summary = await self.history_sync_service.sync(
                    symbols=[command.symbol],
                    timeframes=command.timeframes or ['4h', '1h', '15m', '5m'],
                    limit=command.history_limit,
                )
            except RuntimeError as error:
                return AnalyzeResult(
                    symbol=command.symbol,
                    timeframe=command.timeframe,
                    trigger=command.trigger,
                    pipeline_stage='history_sync_failed',
                    accepted=False,
                    history_sync={
                        'error': {
                            'message': str(error),
                        }
                    },
                )

        try:
            for timeframe in command.timeframes or ['4h', '1h', '15m', '5m']:
                await self.run_indicators(command.symbol, timeframe)
                await self.run_structure(command.symbol, timeframe)

            environment_snapshot = await self.run_environment(command.symbol)
        except RuntimeError as error:
            return AnalyzeResult(
                symbol=command.symbol,
                timeframe=command.timeframe,
                trigger=command.trigger,
                pipeline_stage='insufficient_market_data',
                accepted=False,
                history_sync={
                    'error': {
                        'message': str(error),
                    }
                },
            )
        try:
            candidates = await self.run_signal_detect_all(command.symbol)
        except ValueError as error:
            if 'no supported model candidate found' not in str(error):
                raise

            indicator_snapshot = await self.repository.get_latest_indicator_snapshot(
                command.symbol,
                command.timeframe,
            )
            structure_snapshot = await self.repository.get_latest_structure_snapshot(
                command.symbol,
                command.timeframe,
            )

            return AnalyzeResult(
                symbol=command.symbol,
                timeframe=command.timeframe,
                trigger=command.trigger,
                pipeline_stage='completed_without_candidate',
                accepted=True,
                history_sync=history_summary,
                indicator_snapshot=indicator_snapshot,
                structure_snapshot=structure_snapshot,
                environment_snapshot=environment_snapshot,
                candidate=None,
                score=None,
            )

        scores = []
        for candidate in candidates:
            scores.append(await self.run_signal_score(command.symbol, candidate=candidate))

        score = max(scores, key=lambda item: (item.final_score, item.rule_score))
        candidate = next(
            item for item in candidates if item.signal_uuid == score.signal_uuid
        )
        indicator_snapshot = await self.repository.get_latest_indicator_snapshot(
            command.symbol,
            command.timeframe,
        )
        structure_snapshot = await self.repository.get_latest_structure_snapshot(
            command.symbol,
            command.timeframe,
        )

        return AnalyzeResult(
            symbol=command.symbol,
            timeframe=command.timeframe,
            trigger=command.trigger,
            pipeline_stage='completed',
            accepted=True,
            history_sync=history_summary,
            indicator_snapshot=indicator_snapshot,
            structure_snapshot=structure_snapshot,
            environment_snapshot=environment_snapshot,
            candidate=candidate,
            score=score,
        )

    def _detect_candidates(
        self,
        *,
        symbol: str,
        candles_by_timeframe,
        indicator_snapshots,
        structure_snapshots,
        environment_snapshot,
    ):
        detectors = [
            detect_trend_pullback_candidate,
            detect_fake_break_reversal_candidate,
            detect_breakout_confirm_candidate,
        ]
        candidates = []
        last_error: Exception | None = None

        for detector in detectors:
            try:
                candidates.append(
                    detector(
                        symbol=symbol,
                        candles_by_timeframe=candles_by_timeframe,
                        indicator_snapshots=indicator_snapshots,
                        structure_snapshots=structure_snapshots,
                        environment_snapshot=environment_snapshot,
                    )
                )
            except ValueError as error:
                last_error = error

        if candidates:
            return candidates

        raise ValueError('no supported model candidate found') from last_error
