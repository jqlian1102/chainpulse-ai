# Agent 编排设计

## 1. Agent 角色与职责

系统中的 "Agent" 分为两类：

### 规则 Agent（Python 分析引擎内部模块，纯计算）

| Agent | 职责 | 输入 | 输出 |
|-------|------|------|------|
| Market Context Agent | 环境识别、策略偏好判断 | 多周期 K 线 + 指标 | `environment_label`, `trade_permission`, `strategy_bias` |
| Structure Agent | 高低点识别、支撑阻力、突破判断 | K 线 + 指标 | `structure_label`, `key_levels`, `breakout_status` |
| Signal Agent | 3 大模型候选识别 | 环境 + 结构 + K 线 | `setup_type`, `entry_zone`, `stop_loss`, `take_profit` |
| Scoring Agent | 5 维度规则评分 | 信号候选 + 环境 + 结构 | `rule_score`, `score_breakdown` |

### LLM Agent（NestJS LLM 模块，调用外部模型）

| Agent | 职责 | 输入 | 输出 |
|-------|------|------|------|
| Judge Agent | 候选信号二次裁决 | signal_candidates 完整数据 | `llm_score`, `judge_label`, `risk_flags` |
| Expression Agent | 卡片生成 + 摘要 + 不做单说明 | 裁决结果 + 环境数据 | 推送文案 |
| Review Agent | 复盘 + 知识提炼 | trade_executions + signal 数据 | 复盘报告, 知识条目 |

---

## 2. 编排流程

```
[K 线收盘事件]
     │
     ▼
┌─────────────────────────────┐
│  规则 Agent 流水线（严格串行） │
│                             │
│  1. Market Context Agent    │
│       ↓                     │
│  2. Structure Agent         │
│       ↓                     │
│  3. Signal Agent            │
│       ↓                     │
│  4. Scoring Agent           │
└────────────┬────────────────┘
             │
             ▼
        rule_score >= 65 ?
        ├── No  → 存库（状态: scored）
        │         └─ score >= 50 → Web 观察级展示
        │         └─ score < 50  → 标记 invalidated
        │
        └── Yes → LLM 启用 ?
                  ├── No  → 直接推送（scored → pushed）
                  └── Yes ↓
                          │
                  ┌───────▼────────┐
                  │  Judge Agent   │
                  └───────┬────────┘
                          │
                     judge_label ?
                     ├── reject   → 标记 invalidated
                     ├── cautious → 仓位降一级
                     └── approve  → 保持原建议
                          │
                  ┌───────▼────────────┐
                  │  Expression Agent  │
                  │  (Signal Card)     │
                  └───────┬────────────┘
                          │
                          ▼
                   推送 Telegram + Web
                   状态: pushed → watching

[交易关闭后（异步）]
     │
     ▼
┌────────────────────┐
│  Review Agent      │  ← BullMQ 异步任务
│  (Trade Review)    │
└────────┬───────────┘
         │
         ▼
    写入 trade_reviews

[周期聚合后（异步）]
     │
     ▼
┌────────────────────────┐
│  Review Agent          │  ← BullMQ 异步任务
│  (Knowledge Distill)   │
└────────┬───────────────┘
         │
         ▼
    写入 strategy_knowledge_base
```

---

## 3. 并行与串行规则

| 场景 | 执行方式 | 原因 |
|------|---------|------|
| 规则 Agent 流水线内部 | **严格串行** | 后续 Agent 依赖前序输出 |
| BTC 和 ETH 的分析 | **可并行** | 两个标的互不依赖 |
| Signal Judge → Signal Card | **串行** | Card 依赖 Judge 裁决结果 |
| Market Summary 生成 | **独立** | 不依赖信号流程，由环境变化触发 |
| No Trade Explain 生成 | **独立** | 不依赖信号流程，由环境判断触发 |
| Trade Review | **异步** | 不阻塞实时链路，通过 BullMQ |
| Knowledge Distill | **异步** | 不阻塞实时链路，通过 BullMQ |

---

## 4. 触发机制

### 4.1 K 线收盘事件触发

```
币安 WS kline 事件 (x=true)
     │
     ├─ 5m 收盘 → 触发 5m 分析（所有 Agent）
     ├─ 15m 收盘 → 触发 15m 分析（所有 Agent）
     ├─ 1h 收盘 → 触发 1h 分析 + Market Summary（LLM）
     └─ 4h 收盘 → 触发 4h 分析 + Market Summary（LLM）
```

### 4.2 环境变化触发

- 当 `environment_label` 发生变化时，触发：
  - Market Summary 更新（LLM Expression Agent）
  - 活跃信号有效性重验（Signal Agent 复查）

### 4.3 价格监控触发

- 实时价格进入 `watching` 状态信号的 `entry_zone` → 触发状态变更为 `triggered`
- 实时价格触达 `entered` 状态信号的 `stop_loss` / `take_profit` → 触发状态变更

### 4.4 异步任务触发

| 任务 | 触发条件 | 队列 |
|------|---------|------|
| Trade Review | 交易状态变为 `tp_hit` / `sl_hit` / `manual_exit` | `review` |
| Knowledge Distill | 每周日 / 每月最后一天 | `knowledge` |
| Signal Expiration Check | 每 5 分钟定时 | `maintenance` |
| No Trade Explain | `trade_permission` 变为 `false` | `expression` |

---

## 5. 数据流

### 5.1 规则 Agent 数据流

```
market_candles
     │
     ├─→ [指标计算] → indicator_snapshots
     │
     ├─→ [结构识别] → structure_snapshots
     │
     ├─→ [环境判断] → environment_snapshots
     │         ↑ 依赖 indicator_snapshots
     │
     └─→ [信号识别] → signal_candidates (created)
               ↑ 依赖 environment + structure + indicators
               │
               └─→ [规则评分] → signal_candidates (scored)
                        + signal_score_breakdowns
```

### 5.2 LLM Agent 数据流

```
signal_candidates (scored, rule_score >= 65)
     │
     └─→ [Judge Agent] → signal_candidates (judged)
              │              + llm_score, judge_label
              │
              └─→ [Expression Agent] → alerts (pending)
                       │
                       └─→ [推送服务] → alerts (delivered)

trade_executions (closed)
     │
     └─→ [Review Agent] → trade_reviews
              │
              └─→ [Knowledge Agent] → strategy_knowledge_base
```

---

## 6. 错误处理与重试

| Agent | 失败处理 |
|-------|---------|
| Market Context Agent | 使用上一次有效的环境快照，标记 `stale` |
| Structure Agent | 使用上一次有效的结构快照，标记 `stale` |
| Signal Agent | 跳过本次信号识别，等待下一根 K 线 |
| Scoring Agent | 跳过评分，信号保持 `created` 状态 |
| Judge Agent | 降级策略：`llm_score = rule_score * 0.9`，`judge_label = cautious` |
| Expression Agent | 降级策略：使用程序模板拼装文案 |
| Review Agent | 标记 `pending_retry`，BullMQ 延迟 10 分钟重试，最多 3 次 |
