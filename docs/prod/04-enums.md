# 全局枚举定义

> 本文档是所有枚举值的唯一 source of truth。所有模块（规则引擎、API、LLM、前端）必须使用本文档定义的枚举。

---

## 1. 标的与周期

| 枚举 | 值 | 说明 |
|------|-----|------|
| symbol | `BTCUSDT` | 比特币/USDT 永续合约 |
| symbol | `ETHUSDT` | 以太坊/USDT 永续合约 |
| timeframe | `4h` | 4 小时 |
| timeframe | `1h` | 1 小时 |
| timeframe | `15m` | 15 分钟 |
| timeframe | `5m` | 5 分钟 |

---

## 2. 方向与交易模型

| 枚举 | 值 | 说明 |
|------|-----|------|
| direction | `long` | 做多 |
| direction | `short` | 做空 |
| setup_type | `trend_pullback` | 趋势回踩确认 |
| setup_type | `breakout_confirm` | 结构突破确认 |
| setup_type | `fake_break_reversal` | 假突破反转 |

---

## 3. 环境标签（environment_label）

| 值 | 含义 | 允许的策略 |
|----|------|-----------|
| `uptrend_strong` | 强趋势上行 | 顺势做多为主 |
| `uptrend_weak` | 弱趋势上行 | 轻仓顺势 |
| `downtrend_strong` | 强趋势下行 | 顺势做空为主 |
| `downtrend_weak` | 弱趋势下行 | 轻仓顺势 |
| `range_balanced` | 区间震荡（均衡） | 边界交易 |
| `range_compressed` | 压缩整理（波动收缩） | 等待突破 |
| `breakout_ready` | 即将突破 | 准备突破交易 |
| `fake_break_risk` | 假突破风险区 | 假突破反转 |
| `conflict_zone` | 多周期冲突区 | 观望为主 |
| `no_trade_zone` | 禁止交易区 | 不做单 |

---

## 4. 多周期 Context 标签

每个周期（context_4h / context_1h / context_15m / context_5m）使用以下枚举：

### 趋势类
| 值 | 含义 |
|----|------|
| `uptrend_strong` | 强上行趋势 |
| `uptrend_weak` | 弱上行趋势 |
| `downtrend_strong` | 强下行趋势 |
| `downtrend_weak` | 弱下行趋势 |
| `neutral` | 无明确方向 |

### 结构类
| 值 | 含义 |
|----|------|
| `pullback_in_uptrend` | 上行趋势中的回踩 |
| `pullback_in_downtrend` | 下行趋势中的回抽 |
| `range_balanced` | 区间震荡 |
| `range_compressed` | 压缩整理 |
| `range_edge_upper` | 区间上沿 |
| `range_edge_lower` | 区间下沿 |

### 位置类
| 值 | 含义 |
|----|------|
| `support_retest` | 回踩支撑测试 |
| `resistance_retest` | 回踩阻力测试 |
| `mid_range` | 区间中部（无位置优势） |
| `near_key_level` | 接近关键位 |

### 突破类
| 值 | 含义 |
|----|------|
| `breakout_confirmed` | 向上突破已确认 |
| `breakdown_confirmed` | 向下突破已确认 |
| `breakout_pending` | 接近突破但未确认 |
| `fake_breakout` | 假向上突破 |
| `fake_breakdown` | 假向下突破 |

### 触发类（主要用于 5m）
| 值 | 含义 |
|----|------|
| `trigger_confirmed` | 触发已确认 |
| `trigger_pending` | 等待触发 |
| `trigger_failed` | 触发失败 |
| `no_trigger` | 无触发信号 |

---

## 5. 多周期一致性（alignment_status）

| 值 | 含义 |
|----|------|
| `fully_aligned` | 完全一致 |
| `mostly_aligned` | 基本一致（有小分歧） |
| `partially_conflicted` | 部分冲突 |
| `strongly_conflicted` | 严重冲突 |

---

## 6. 信号状态（signal_status）

| 值 | 含义 | 可转换到 |
|----|------|---------|
| `created` | 候选信号生成 | scored |
| `scored` | 已完成规则评分 | judged, invalidated |
| `judged` | 已完成 LLM 裁决 | pushed, invalidated |
| `pushed` | 已推送 | watching |
| `watching` | 观察中 | triggered, invalidated, expired, user_skipped |
| `triggered` | 触发条件达成 | entered |
| `entered` | 已入场 | tp_hit, sl_hit, manual_exit |
| `tp_hit` | 止盈触达 | （终态） |
| `sl_hit` | 止损触达 | （终态） |
| `manual_exit` | 手动平仓 | （终态） |
| `invalidated` | 逻辑失效 | （终态） |
| `expired` | 超时过期 | （终态） |
| `user_skipped` | 用户跳过 | （终态） |

---

## 7. LLM 裁决相关

| 枚举 | 值 | 含义 |
|------|-----|------|
| judge_label | `approve` | 可推送 |
| judge_label | `cautious` | 可关注但降仓 |
| judge_label | `reject` | 不建议推送 |
| position_hint | `light` | 轻仓 |
| position_hint | `medium` | 中仓 |
| position_hint | `heavy` | 重仓 |

---

## 8. 风险与置信度

| 枚举 | 值 |
|------|-----|
| risk_level | `low` / `medium` / `high` |
| confidence_level | `high` / `medium` / `low` |

---

## 9. 交易结果

| 枚举 | 值 | 含义 |
|------|-----|------|
| result_label | `tp_hit` | 止盈 |
| result_label | `sl_hit` | 止损 |
| result_label | `manual_exit` | 手动平仓 |
| result_label | `breakeven` | 保本 |

---

## 10. 复盘与知识库

| 枚举 | 值 |
|------|-----|
| review_type | `trade` / `weekly` / `monthly` |
| execution_quality | `excellent` / `good` / `acceptable` / `poor` |
| outcome_quality | `excellent` / `good` / `acceptable` / `poor` |
| knowledge_type | `success_pattern` / `failure_pattern` / `high_risk_pattern` / `filter_suggestion` / `execution_bias` |

---

## 11. 推送相关

| 枚举 | 值 |
|------|-----|
| alert_channel | `telegram` / `web` |
| alert_type | `signal_card` / `no_trade` / `invalidation` / `tp_hit` / `sl_hit` / `summary` / `environment_change` |
| delivery_status | `pending` / `sent` / `failed` / `retrying` |

---

## 12. LLM 调用状态

| 枚举 | 值 | 含义 |
|------|-----|------|
| llm_status | `success` | 调用成功且输出合法 |
| llm_status | `parse_error` | 输出 JSON 解析失败 |
| llm_status | `timeout` | 调用超时 |
| llm_status | `rejected` | 输出校验不通过 |
| llm_status | `fallback` | 降级到备用模型 |
| llm_status | `degraded` | 完全降级，使用规则结果 |
