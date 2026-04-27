export function formatDirection(value: string | null | undefined): string {
  if (value === 'long') {
    return '做多';
  }

  if (value === 'short') {
    return '做空';
  }

  return value ?? '未知';
}

export function formatSetupType(value: string | null | undefined): string {
  if (value === 'all') {
    return '全部策略';
  }

  if (value === 'trend_pullback') {
    return '趋势回踩确认';
  }

  if (value === 'breakout_confirm') {
    return '结构突破确认';
  }

  if (value === 'fake_break_reversal') {
    return '假突破反转';
  }

  return value ?? '未知模型';
}

export function formatOverlayLevelKind(
  value: 'entry' | 'stop' | 'target' | 'support' | 'resistance',
): string {
  const labels: Record<typeof value, string> = {
    entry: '入场区',
    stop: '止损',
    target: '止盈',
    support: '支撑区',
    resistance: '阻力区',
  };

  return labels[value];
}

export function formatSignalStatus(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    created: '已创建',
    scored: '已评分',
    judged: '已裁决',
    pushed: '已推送',
    watching: '观察中',
    triggered: '已触发',
    entered: '已入场',
    tp_hit: '止盈达成',
    sl_hit: '止损触发',
    manual_exit: '手动平仓',
    invalidated: '已失效',
    expired: '已过期',
    user_skipped: '用户跳过',
  };

  return value ? labels[value] ?? value : '未知状态';
}

export function formatEnvironmentLabel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    uptrend_strong: '强势上升趋势',
    uptrend_weak: '偏强上升趋势',
    downtrend_strong: '强势下降趋势',
    downtrend_weak: '偏弱下降趋势',
    range_balanced: '均衡震荡',
    range_compressed: '压缩震荡',
    breakout_ready: '临近突破',
    fake_break_risk: '假突破风险',
    conflict_zone: '周期冲突区',
    no_trade_zone: '不交易区',
  };

  return value ? labels[value] ?? value : '未知环境';
}

export function formatRiskLevel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    low: '低',
    medium: '中',
    high: '高',
  };

  return value ? labels[value] ?? value : '未知';
}

export function formatAlignmentStatus(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    aligned: '一致',
    fully_aligned: '完全一致',
    mostly_aligned: '大体一致',
    partially_conflicted: '部分冲突',
    strongly_conflicted: '强烈冲突',
  };

  return value ? labels[value] ?? value : '未知';
}

export function formatContextLabel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    uptrend_strong: '强势上升趋势',
    uptrend_weak: '偏强上升趋势',
    downtrend_strong: '强势下降趋势',
    downtrend_weak: '偏弱下降趋势',
    range_balanced: '均衡震荡',
    range_compressed: '压缩震荡',
    range_edge_upper: '震荡上沿',
    range_edge_lower: '震荡下沿',
    pullback_in_uptrend: '上升趋势回踩',
    pullback_in_downtrend: '下降趋势反抽',
    trigger_confirmed: '触发确认',
    trigger_pending: '等待触发',
    no_trigger: '暂无触发',
    breakout_live: '突破进行中',
    reclaim_confirmed: '回收确认',
    neutral: '中性',
  };

  return value ? labels[value] ?? value : '暂无';
}

export function formatStructureLabel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    pullback_in_uptrend: '上升趋势回踩',
    pullback_in_downtrend: '下降趋势反抽',
    breakout_ready: '临近突破',
    breakout_live: '突破进行中',
    fake_break_risk: '假突破风险',
    neutral: '中性结构',
    range_balanced: '均衡震荡',
    range_compressed: '压缩震荡',
    range_edge_upper: '震荡上沿',
    range_edge_lower: '震荡下沿',
  };

  return value ? labels[value] ?? value : '暂无';
}

export function formatStructureHealth(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    healthy: '健康',
    weakening: '转弱',
    broken: '破坏',
    neutral: '中性',
  };

  return value ? labels[value] ?? value : '暂无';
}

export function formatNoTradeReason(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    'Range center without clear edge.': '当前处于区间中部，边界不清晰，暂不交易。',
    'Higher timeframes are not aligned.': '高周期之间暂未形成一致方向，先等待对齐。',
  };

  return value ? labels[value] ?? value : '暂无';
}

export function formatRiskFlag(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    trend_intact: '趋势结构完整',
    pullback_orderly: '回踩节奏有序',
    resistance_nearby: '上方阻力较近',
    breakout_live: '突破进行中',
    breakout_confirmed: '突破确认完成',
    volatility_too_low: '波动率过低',
    volatility_too_high: '波动率过高',
    reclaim_confirmed: '回收确认',
    htf_conflict: '高周期冲突',
    rr_tight: '盈亏比偏紧',
    range_center: '位于区间中部',
    confirmation_missing: '确认条件不足',
  };

  return value ? labels[value] ?? value : '暂无';
}

export function formatScoreItem(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    environment: '环境匹配',
    structure: '结构质量',
    location: '位置质量',
    trigger: '触发确认',
    risk_adjust: '风控修正',
    breakout_quality: '突破质量',
    confirmation: '确认强度',
    fake_break_quality: '假突破质量',
    trigger_confirmation: '触发确认',
    environment_match: '环境协同',
  };

  return value ? labels[value] ?? value : '暂无';
}

export function formatPositionHint(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    light: '轻仓',
    medium: '中仓',
    heavy: '重仓',
  };

  return value ? labels[value] ?? value : '未知';
}

export function formatExecutionMode(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    manual_confirm: '人工确认执行',
  };

  return value ? labels[value] ?? value : '未知模式';
}

export function formatDashboardRuntimeStatus(value: string): string {
  const labels: Record<string, string> = {
    normal: '正常',
    delayed: '延迟',
    disconnected: '断开',
    degraded: '降级',
    retrying: '重试中',
    failed: '失败',
    error: '异常',
  };

  return labels[value] ?? value;
}

export function formatAnalysisViewState(
  value: 'ready' | 'snapshot_pending' | 'symbol_inactive' | 'data_delayed',
): string {
  const labels: Record<typeof value, string> = {
    ready: '分析数据就绪',
    snapshot_pending: '等待分析快照',
    symbol_inactive: '标的未启用',
    data_delayed: '数据更新延迟',
  };

  return labels[value];
}

export function formatAnalysisViewStateBadge(
  value: 'ready' | 'snapshot_pending' | 'symbol_inactive' | 'data_delayed',
): string {
  if (value === 'ready') {
    return '正常';
  }

  if (value === 'data_delayed') {
    return '延迟';
  }

  return '待初始化';
}

export function formatAnalysisViewStateAction(
  value: 'ready' | 'snapshot_pending' | 'symbol_inactive' | 'data_delayed',
): string {
  if (value === 'symbol_inactive') {
    return '先到系统设置页确认 BTC / ETH 是否仍在启用标的列表中。';
  }

  if (value === 'data_delayed') {
    return '分析链路暂未拿到足够新的行情，建议优先查看总览页或运行诊断页的数据源状态。';
  }

  if (value === 'snapshot_pending') {
    return '先运行历史补全或演示数据脚本，等环境快照与摘要写入后再查看。';
  }

  return '当前状态正常，可以继续查看多周期结构、候选信号与复盘结果。';
}

export function formatJobStatus(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    queued: '排队中',
    running: '执行中',
    success: '成功',
    failed: '失败',
    idle: '空闲',
  };

  return value ? labels[value] ?? value : '未知';
}

export function formatPipelineStage(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    completed: '分析完成',
    completed_without_candidate: '分析完成，但未触发信号',
    history_sync_failed: '历史回补失败',
    insufficient_market_data: '行情数据不足',
    internal_error: '内部处理异常',
  };

  return value ? labels[value] ?? value : '未知阶段';
}

export function formatScoreSource(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    rule: '规则',
    llm: 'LLM',
  };

  return value ? labels[value] ?? value : '未知来源';
}

export function formatJudgeLabel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    approve: '通过',
    cautious: '谨慎通过',
    reject: '拒绝',
  };

  return value ? labels[value] ?? value : '未知';
}

export function formatLlmRunStatus(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    success: '主模型成功',
    fallback: '备用模型成功',
    degraded: '降级结果',
    failed: '失败',
  };

  return value ? labels[value] ?? value : '未知';
}

export function formatTradableSummary(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    tradable: '可交易',
    blocked: '不建议交易',
  };

  return value ? labels[value] ?? value : '暂无';
}

export function formatResultLabel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    tp_hit: '止盈',
    sl_hit: '止损',
    manual_exit: '手动平仓',
    breakeven: '保本',
  };

  return value ? labels[value] ?? value : '进行中';
}

export function formatReviewQuality(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    excellent: '优秀',
    good: '良好',
    acceptable: '可接受',
    poor: '较差',
  };

  return value ? labels[value] ?? value : '暂无';
}

export function formatReviewType(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    trade: '单笔复盘',
    weekly: '周复盘',
    monthly: '月复盘',
  };

  return value ? labels[value] ?? value : '未知复盘';
}

export function formatKnowledgeType(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    success_pattern: '成功模式',
    failure_pattern: '失败模式',
    high_risk_pattern: '高风险模式',
    filter_suggestion: '过滤建议',
    execution_bias: '执行偏差',
  };

  return value ? labels[value] ?? value : '未知类型';
}

export function formatBusinessText(value: string | null | undefined): string {
  if (!value) {
    return '暂无';
  }

  const exactLabels: Record<string, string> = {
    period_review: '周期复盘',
    all: '全部环境',
    followed_plan: '按计划执行',
    deviated_plan: '偏离计划执行',
  };

  if (exactLabels[value]) {
    return exactLabels[value];
  }

  const replacements: Array<[string, string]> = [
    ['Range center without clear edge.', '当前处于区间中部，边界不清晰。'],
    ['Higher timeframes are not aligned.', '高周期之间暂未形成一致方向。'],
    ['Current environment', '当前环境'],
    ['risk level', '风险等级'],
    ['strong support', '关键支撑'],
    ['trade permission', '交易许可'],
    ['followed_plan', '按计划执行'],
    ['deviated_plan', '偏离计划执行'],
    ['period_review', '周期复盘'],
    ['uptrend_strong', '强势上升趋势'],
    ['uptrend_weak', '偏强上升趋势'],
    ['downtrend_strong', '强势下降趋势'],
    ['downtrend_weak', '偏弱下降趋势'],
    ['range_balanced', '均衡震荡'],
    ['range_compressed', '压缩震荡'],
    ['range_edge_upper', '震荡上沿'],
    ['range_edge_lower', '震荡下沿'],
    ['pullback_in_uptrend', '上升趋势回踩'],
    ['pullback_in_downtrend', '下降趋势反抽'],
    ['trigger_confirmed', '触发确认'],
    ['trigger_pending', '等待触发'],
    ['no_trigger', '暂无触发'],
    ['breakout_live', '突破进行中'],
    ['reclaim_confirmed', '回收确认'],
    ['neutral', '中性'],
    ['conflict_zone', '周期冲突区'],
    ['no_trade_zone', '不交易区'],
    ['trend_pullback', '趋势回踩确认'],
    ['breakout_confirm', '结构突破确认'],
    ['fake_break_reversal', '假突破反转'],
    ['success_pattern', '成功模式'],
    ['failure_pattern', '失败模式'],
    ['high_risk_pattern', '高风险模式'],
    ['filter_suggestion', '过滤建议'],
    ['execution_bias', '执行偏差'],
    ['tp_hit', '止盈'],
    ['sl_hit', '止损'],
    ['manual_exit', '手动平仓'],
    ['breakeven', '保本'],
  ];

  let next = value;

  for (const [source, target] of replacements) {
    next = next.split(source).join(target);
  }

  return next;
}

export function formatDateTimeLabel(value: string | null | undefined): string {
  if (!value) {
    return '暂无';
  }

  return new Date(value).toLocaleString('zh-CN', {
    hour12: false,
    timeZone: 'Asia/Shanghai',
  });
}

export function formatLocalDateTimeLabel(value: string | null | undefined): string {
  if (!value) {
    return '暂无';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString('zh-CN', {
    hour12: false,
  });
}

export function formatChatContentTimestamps(value: string | null | undefined): string {
  if (!value) {
    return '';
  }

  return value.replace(
    /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g,
    (match) => formatLocalDateTimeLabel(match),
  );
}

export function formatConfidenceLevel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    high: '高可信',
    medium: '中可信',
    low: '低可信',
  };

  return value ? labels[value] ?? value : '未知可信度';
}

export function formatEventPayloadKey(value: string): string {
  const labels: Record<string, string> = {
    judge_label: '裁决结论',
    llm_score: 'LLM 评分',
    final_score: '最终评分',
    position_hint_adjustment: '仓位调整',
    key_risk_comment: '核心风险',
    no_trade_reason: '不做单说明',
    next_observation: '后续观察点',
    run_status: '运行状态',
    reason: '原因',
    channel: '通道',
    trigger_status: '触发状态',
    trade_uuid: '交易编号',
    entry_price: '入场价格',
    entered_at: '入场时间',
    followed_plan: '是否按计划',
    exit_price: '出场价格',
    pnl_percent: '盈亏百分比',
    rr_realized: '实际 RR',
    exited_at: '出场时间',
    result_label: '结果标签',
    trigger_price: '触发价格',
    expired_after_hours: '过期小时数',
    candle_time: 'K 线时间',
  };

  return labels[value] ?? value;
}

export function formatEventType(value: string): string {
  const labels: Record<string, string> = {
    signal_created: '信号创建',
    signal_scored: '规则评分',
    signal_judged: 'LLM 裁决',
    signal_pushed: '推送完成',
    signal_watching: '进入观察',
    signal_triggered: '价格触发',
    signal_invalidated: '信号失效',
    signal_expired: '信号过期',
    signal_skipped: '用户跳过',
    signal_entered: '确认入场',
    signal_tp_hit: '止盈达成',
    signal_sl_hit: '止损触发',
    signal_manual_exit: '手动平仓',
  };

  return labels[value] ?? value;
}
