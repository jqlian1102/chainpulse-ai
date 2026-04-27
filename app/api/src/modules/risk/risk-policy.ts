interface ExecutionRiskInput {
  signal_status: string;
  direction: string;
  setup_type: string | null;
  alignment_status: string | null;
  context_4h: string | null;
  context_1h: string | null;
  environment_label: string | null;
  rr_estimate: string | null;
  stop_loss: string | null;
  position_hint: string | null;
  risk_flags: string[];
  expires_at: Date | null;
  available_timeframes: string[];
}

export interface ExecutionRiskDecision {
  blockers: string[];
  warnings: string[];
  recommendedPositionHint: string | null;
}

interface ExecutionRiskOptions {
  requireTriggered?: boolean;
}

export function evaluateExecutionRiskPolicy(
  input: ExecutionRiskInput,
  minRr: number,
  options: ExecutionRiskOptions = {},
  now = new Date(),
): ExecutionRiskDecision {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const rrEstimate = Number(input.rr_estimate ?? 0);

  if ((options.requireTriggered ?? true) && input.signal_status !== 'triggered') {
    blockers.push('当前信号还未进入可确认入场状态。');
  }

  if (!input.stop_loss) {
    blockers.push('当前信号缺少止损位，不能进入执行流程。');
  }

  if (rrEstimate < minRr) {
    blockers.push(`当前 RR 低于系统阈值 ${minRr.toFixed(1)}，不建议执行。`);
  }

  if (input.environment_label === 'no_trade_zone') {
    blockers.push('当前环境属于禁止交易区，程序侧已拦截执行。');
  }

  if (input.alignment_status === 'strongly_conflicted') {
    blockers.push('当前多周期处于强冲突状态，程序侧已拦截执行。');
  }

  if (hasStrongFourHourConflict(input.direction, input.context_4h)) {
    blockers.push('4H 大周期方向与当前开仓方向强冲突，程序侧已拦截执行。');
  }

  if (hasStrongOneHourConflict(input.direction, input.context_1h)) {
    blockers.push('1H 中周期方向与当前开仓方向强冲突，程序侧已拦截执行。');
  }

  if (
    input.setup_type === 'fake_break_reversal' &&
    isStrongTrendContext(input.context_4h)
  ) {
    blockers.push('假突破反转模型不适合在 4H 强单边环境中执行。');
  }

  const missingTimeframes = resolveMissingRequiredTimeframes(
    input.setup_type,
    input.available_timeframes,
  );

  if (missingTimeframes.length > 0 && input.setup_type) {
    blockers.push(
      `当前系统未启用 ${missingTimeframes.join('、')} 周期，${input.setup_type} 模型暂不允许执行。`,
    );
  }

  if (input.expires_at && input.expires_at.getTime() <= now.getTime()) {
    blockers.push('当前信号已经过期，不能继续执行。');
  }

  let recommendedPositionHint = input.position_hint;

  // 风险标记较多时，程序侧会强制把执行建议收敛为轻仓。
  if (input.risk_flags.length >= 3) {
    warnings.push('风险标记达到 3 项及以上，建议仅使用轻仓执行。');
    recommendedPositionHint = 'light';
  }

  if (input.position_hint === 'light') {
    warnings.push('当前信号本身已建议轻仓，执行时应控制风险暴露。');
  }

  if (input.environment_label === 'conflict_zone') {
    warnings.push('当前环境处于冲突区，建议等待更清晰的结构确认。');
  }

  if (input.risk_flags.includes('volatility_too_high')) {
    warnings.push('当前波动率偏高，执行时需防止假动作和滑点扩大。');
  }

  if (
    input.setup_type === 'breakout_confirm' &&
    input.risk_flags.includes('volatility_too_low')
  ) {
    warnings.push('突破确认当前处于低波动环境，建议仅轻仓跟踪，等待放量确认。');
    recommendedPositionHint = 'light';
  }

  if (!input.available_timeframes.includes('5m')) {
    warnings.push('当前未启用 5m 周期，自动触发与生命周期跟踪会降级。');
  }

  return {
    blockers,
    warnings,
    recommendedPositionHint,
  };
}

export function resolveRiskAdjustedPositionHint(
  current: string | null,
  riskFlags: string[],
  rrEstimate: string | null,
  finalScore: string,
): string {
  const rr = Number(rrEstimate ?? 0);

  if (riskFlags.length >= 3 || rr < 1.5) {
    return 'light';
  }

  if (Number(finalScore) >= 90 && rr >= 2 && riskFlags.length <= 1) {
    return 'heavy';
  }

  if (Number(finalScore) >= 80) {
    return 'medium';
  }

  return current ?? 'light';
}

function hasStrongFourHourConflict(direction: string, context4h: string | null): boolean {
  return (
    (direction === 'long' && context4h === 'downtrend_strong') ||
    (direction === 'short' && context4h === 'uptrend_strong')
  );
}

function hasStrongOneHourConflict(direction: string, context1h: string | null): boolean {
  return (
    (direction === 'long' && context1h === 'downtrend_strong') ||
    (direction === 'short' && context1h === 'uptrend_strong')
  );
}

function isStrongTrendContext(context4h: string | null): boolean {
  return context4h === 'uptrend_strong' || context4h === 'downtrend_strong';
}

function resolveMissingRequiredTimeframes(
  setupType: string | null,
  availableTimeframes: string[],
): string[] {
  const requiredTimeframes = resolveRequiredTimeframes(setupType);
  return requiredTimeframes.filter((timeframe) => !availableTimeframes.includes(timeframe));
}

function resolveRequiredTimeframes(setupType: string | null): string[] {
  if (setupType === 'trend_pullback') {
    return ['4h', '1h', '15m'];
  }

  if (setupType === 'breakout_confirm') {
    return ['4h', '1h', '15m'];
  }

  if (setupType === 'fake_break_reversal') {
    return ['4h', '15m'];
  }

  return [];
}
