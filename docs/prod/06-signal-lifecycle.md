# 信号生命周期状态机

## 1. 状态流转图

```
created
  │
  ▼
scored ──────────────────┐
  │                      │ (rule_score < 50)
  ▼                      ▼
judged ──▶ [reject] ──▶ invalidated
  │
  ├──▶ [cautious/approve + 通过风控]
  ▼
pushed
  │
  ▼
watching
  │
  ├──▶ triggered ──▶ entered ──┬──▶ tp_hit        (终态)
  │                            ├──▶ sl_hit        (终态)
  │                            └──▶ manual_exit   (终态)
  ├──▶ invalidated                                (终态)
  ├──▶ expired                                    (终态)
  └──▶ user_skipped                               (终态)
```

---

## 2. 状态说明

| 状态 | 含义 | 是否终态 |
|------|------|---------|
| `created` | 候选信号生成，尚未评分 | 否 |
| `scored` | 规则评分完成 | 否 |
| `judged` | LLM 裁决完成（仅 rule_score >= 65 才走此步） | 否 |
| `pushed` | 已推送到 Telegram / Web | 否 |
| `watching` | 等待市场到达入场区间 | 否 |
| `triggered` | 价格进入 entry_zone，触发条件达成 | 否 |
| `entered` | 用户确认入场 | 否 |
| `tp_hit` | 价格触达止盈目标 | 是 |
| `sl_hit` | 价格触达止损位 | 是 |
| `manual_exit` | 用户手动平仓 | 是 |
| `invalidated` | 逻辑失效（结构破坏、环境切换等） | 是 |
| `expired` | 超过有效时间窗口未触发 | 是 |
| `user_skipped` | 用户主动跳过此信号 | 是 |

---

## 3. 状态转换规则

| 序号 | 从 | 到 | 触发条件 | 触发者 |
|------|-----|-----|---------|--------|
| 1 | created | scored | 规则评分完成 | 系统（分析流水线） |
| 2 | scored | judged | LLM 裁决完成 | 系统（LLM 调用），仅 rule_score >= 65 |
| 3 | scored | invalidated | rule_score < 50 | 系统 |
| 4 | scored | pushed | rule_score >= 65 且 LLM 未启用时直接推送 | 系统（LLM 关闭的降级路径） |
| 5 | judged | pushed | judge_label != reject 且通过程序风控校验 | 系统 |
| 6 | judged | invalidated | judge_label == reject | 系统 |
| 7 | pushed | watching | 信号推送完成，进入观察期 | 系统（自动） |
| 8 | watching | triggered | 实时价格进入 entry_zone | 系统（价格监控） |
| 9 | watching | invalidated | 结构失效 / 环境从可交易切为 no_trade_zone | 系统（分析流水线） |
| 10 | watching | expired | 超过有效时间窗口（默认 4H） | 系统（定时检查） |
| 11 | watching | user_skipped | 用户主动跳过 | 用户（API: PATCH /signals/:id/skip） |
| 12 | triggered | entered | 用户确认已入场 | 用户（API: POST /trades） |
| 13 | entered | tp_hit | 价格触达 take_profit_1 或 take_profit_2 | 系统（价格监控） |
| 14 | entered | sl_hit | 价格触达 stop_loss | 系统（价格监控） |
| 15 | entered | manual_exit | 用户手动平仓 | 用户（API: PATCH /trades/:id） |

---

## 4. 特殊路径说明

### 4.1 LLM 未启用时的路径
若系统设置 `llm_enabled = false`，信号直接从 `scored` → `pushed`（跳过 judged），条件为 rule_score >= 65。

### 4.2 rule_score 50-64 的信号
- 不推送 Telegram
- 在 Web 信号中心显示为"观察级"
- 状态停留在 `scored`，不继续流转
- 若后续分析中分数提升到 >= 65，可重新进入流水线

### 4.3 信号过期机制
- 默认有效窗口：4H（可在 system_settings 中配置）
- 从 `pushed` / `watching` 状态开始计时
- 到期自动标记为 `expired`
- 通过 `signal_candidates.expires_at` 字段控制

---

## 5. 状态变化记录

每次状态变化都写入 `signal_events` 表：

```sql
INSERT INTO signal_events (
  signal_uuid,
  event_type,
  from_status,
  to_status,
  event_time,
  event_payload
) VALUES (
  'sig_001',
  'status_change',
  'watching',
  'triggered',
  NOW(),
  '{"trigger_price": 84350, "entry_zone": [84250, 84400]}'
);
```

### event_payload 示例

| 转换 | payload 内容 |
|------|-------------|
| created → scored | `{"rule_score": 78}` |
| scored → judged | `{"llm_score": 71, "judge_label": "cautious"}` |
| watching → triggered | `{"trigger_price": 84350}` |
| watching → invalidated | `{"reason": "structure_damaged", "current_price": 83800}` |
| watching → expired | `{"expired_after_hours": 4}` |
| entered → tp_hit | `{"exit_price": 84850, "pnl_percent": 0.65}` |

---

## 6. 前端展示建议

### 信号详情页 - 时间线组件
按时间倒序展示所有 signal_events，每条包含：
- 时间戳
- 状态变化（from → to）
- 关键数据（价格、分数等）

### 信号中心 - 状态筛选
提供状态分组筛选：
- 活跃中：watching, triggered, entered
- 已完成：tp_hit, sl_hit, manual_exit
- 已失效：invalidated, expired, user_skipped
- 待处理：created, scored, judged
