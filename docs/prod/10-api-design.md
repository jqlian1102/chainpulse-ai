# 核心 API 设计

## 1. 总体规范

| 项目 | 规范 |
|------|------|
| 前缀 | `/api/v1` |
| 鉴权 | `Authorization: Bearer <token>`（初版简单 token） |
| 时间格式 | ISO 8601：`2026-04-08T12:00:00Z` |
| 风格 | REST |

### 通用成功响应

```json
{ "code": 0, "message": "ok", "data": {} }
```

### 通用失败响应

```json
{ "code": 4001, "message": "invalid parameter", "data": null }
```

### 通用分页

```json
{
  "list": [],
  "pagination": { "page": 1, "page_size": 20, "total": 100 }
}
```

---

## 2. 行情与分析 API

### 2.1 获取支持的标的

```
GET /api/v1/symbols
```

响应示例：
```json
{
  "code": 0, "message": "ok",
  "data": [
    { "symbol": "BTCUSDT", "base_asset": "BTC", "quote_asset": "USDT", "market_type": "perp", "is_active": true },
    { "symbol": "ETHUSDT", "base_asset": "ETH", "quote_asset": "USDT", "market_type": "perp", "is_active": true }
  ]
}
```

### 2.2 获取 K 线数据

```
GET /api/v1/market/candles?symbol=BTCUSDT&timeframe=15m&limit=100
```

### 2.3 获取最新指标快照

```
GET /api/v1/analysis/indicators/latest?symbol=BTCUSDT&timeframe=1h
```

响应 data 包含：ema7, ema21, ema55, ema100, ema200, atr, volatility_score, trend_slope_score

### 2.4 获取最新结构快照

```
GET /api/v1/analysis/structure/latest?symbol=BTCUSDT&timeframe=15m
```

响应 data 包含：structure_label, recent_high, recent_low, breakout_status, fake_break_status, structure_health, support_zone, resistance_zone

### 2.5 获取最新环境快照

```
GET /api/v1/analysis/environment/latest?symbol=BTCUSDT
```

响应 data 包含：environment_label, environment_confidence, strategy_bias, trade_permission, no_trade_reason, context_4h/1h/15m/5m, alignment_status, risk_level

### 2.6 获取市场摘要

```
GET /api/v1/analysis/summary/latest?symbol=BTCUSDT
```

响应 data 包含：summary_short, summary_long, strategy_hint, risk_note, tradable_summary

---

## 3. 信号 API

### 3.1 获取信号列表

```
GET /api/v1/signals?symbol=BTCUSDT&status=pushed&min_score=65&page=1&page_size=20
```

查询参数：symbol, setup_type, direction, status, min_score, max_score, page, page_size

### 3.2 获取信号详情

```
GET /api/v1/signals/:signal_uuid
```

响应 data 包含完整信号信息：基本信息、多周期 context、入场/止损/止盈、各项评分、仓位建议、风险标记、做单/不做单理由

### 3.3 获取信号时间线

```
GET /api/v1/signals/:signal_uuid/events
```

返回该信号的所有生命周期事件（状态变化、评分、推送等）

### 3.4 获取当前高优先级信号

```
GET /api/v1/signals/latest/high-priority?symbol=BTCUSDT
```

返回 signal_status 在 watching/triggered 且 final_score >= 80 的信号

### 3.5 手动触发信号重算

```
POST /api/v1/signals/recalculate
Body: { "symbol": "BTCUSDT" }
```

返回异步 job_id

### 3.6 用户跳过信号

```
PATCH /api/v1/signals/:signal_uuid/skip
```

将 watching 状态的信号标记为 user_skipped

---

## 4. 交易执行 API

### 4.1 创建交易记录

```
POST /api/v1/trades
Body: {
  "signal_uuid": "sig_001",
  "symbol": "BTCUSDT",
  "direction": "long",
  "entered_at": "2026-04-08T12:05:00Z",
  "entry_price": 84310,
  "stop_loss": 83980,
  "take_profit": 84850,
  "followed_plan": true,
  "execution_notes": "按计划进场"
}
```

### 4.2 更新交易结果

```
PATCH /api/v1/trades/:trade_uuid
Body: {
  "exited_at": "2026-04-08T14:20:00Z",
  "exit_price": 84860,
  "result_label": "tp_hit",
  "pnl_amount": 550,
  "pnl_percent": 0.65,
  "rr_realized": 1.9
}
```

### 4.3 获取交易列表

```
GET /api/v1/trades?symbol=BTCUSDT&result_label=tp_hit&page=1&page_size=20
```

### 4.4 获取交易详情

```
GET /api/v1/trades/:trade_uuid
```

---

## 5. 复盘 API

### 5.1 触发单笔复盘

```
POST /api/v1/reviews/trade
Body: { "trade_uuid": "trade_001" }
```

返回异步 job_id

### 5.2 获取单笔复盘结果

```
GET /api/v1/reviews/trade/:trade_uuid
```

### 5.3 获取周期复盘

```
GET /api/v1/reviews/period?type=weekly&start=2026-04-01&end=2026-04-07
```

---

## 6. 知识库 API

### 6.1 获取知识条目列表

```
GET /api/v1/knowledge?knowledge_type=success_pattern&setup_type=trend_pullback&page=1
```

### 6.2 获取知识条目详情

```
GET /api/v1/knowledge/:id
```

---

## 7. LLM 审计 API

### 7.1 获取调用列表

```
GET /api/v1/llm/runs?task_type=signal_judge&status=success&page=1
```

### 7.2 获取调用详情

```
GET /api/v1/llm/runs/:run_uuid
```

---

## 8. 配置 API

### 8.1 获取系统配置

```
GET /api/v1/settings
```

### 8.2 更新系统配置

```
PATCH /api/v1/settings
Body: { "score_threshold_push": 68, "min_rr": 1.8, "llm_enabled": true }
```

---

## 9. 异步任务 API

```
GET /api/v1/jobs/:job_id
```

返回：job_id, status (queued/running/success/failed), started_at, finished_at

---

## 10. WebSocket 事件（P2）

通过 Socket.io 推送：

| 事件 | payload | 说明 |
|------|---------|------|
| `signal.status_changed` | `{ signal_uuid, from_status, to_status, timestamp }` | 信号状态变化 |
| `trade.updated` | `{ trade_uuid, result_label, pnl_percent }` | 交易结果更新 |
| `analysis.environment_changed` | `{ symbol, old_label, new_label }` | 环境切换 |

---

## 11. 错误码

### 参数类
| 码 | 含义 |
|----|------|
| 4001 | 参数错误 |
| 4002 | 缺少必填参数 |
| 4003 | 枚举值非法 |
| 4004 | 时间范围非法 |

### 业务类
| 码 | 含义 |
|----|------|
| 4101 | symbol 不存在 |
| 4102 | signal 不存在 |
| 4103 | trade 不存在 |
| 4104 | review 不存在 |
| 4105 | knowledge 不存在 |
| 4106 | 无可复盘数据 |
| 4107 | 信号状态不允许此操作 |

### 系统类
| 码 | 含义 |
|----|------|
| 5001 | 内部错误 |
| 5002 | LLM 服务异常 |
| 5003 | 行情数据源异常 |
| 5004 | 推送服务异常 |
| 5005 | 数据库写入异常 |

---

## 12. 开发优先级

### 第一阶段
行情/指标/结构查询、环境快照、信号列表/详情、交易记录、系统设置

### 第二阶段
LLM 审计、知识库、异步任务状态、单笔复盘

### 第三阶段
WebSocket 推送、周期复盘、半自动执行接口
