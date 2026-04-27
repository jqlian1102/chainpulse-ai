# Prompt 模板正式版 v1

## 1. 文档说明

### 1.1 文档目标
本文档是 BTC / ETH 行情 AI Agent 系统 LLM Prompt 的正式版本，基于草案 v1 进行系统性优化，结合 PRD、交易模型规则、LLM 接入文档、API 设计和数据表设计，确保 Prompt 在工程落地中具备：

1. **稳定性**：输出格式固定、字段不漂移
2. **可解释性**：每个结论都有依据链
3. **可审计性**：输入输出可追溯、可比对
4. **可校验性**：枚举值闭合、分数有界、数值不可篡改
5. **可降级性**：LLM 失败时可回退规则模板

### 1.2 适用范围
系统 v1.0 中以下 6 个 LLM 节点：

| 节点 | 调用时机 | 模型建议 |
|------|---------|---------|
| Market Summary | 15m/1H/4H 定时 + 环境变化 | 小模型 |
| Signal Judge | rule_score >= 65 时触发 | 强模型 |
| Signal Card | 裁决通过后生成 | 小模型 |
| No Trade Explanation | 不做单时解释 | 小模型 |
| Trade Review | 交易关闭后 | 强模型 |
| Knowledge Distill | 周/月复盘聚合后 | 强模型 |

### 1.3 与草案 v1 的主要变更
详见文档末尾「附录：草案对比与优化说明」。

---

## 2. 全局约束（所有 Prompt 共享）

### 2.1 统一系统角色

```text
你是 BTC/ETH 合约交易辅助系统的分析助手。你的所有输出必须严格基于输入的结构化数据。

你必须遵守以下硬性约束：
1. 禁止修改输入中的任何数值（价格、分数、百分比等）
2. 禁止臆造输入中不存在的技术指标、新闻、宏观数据或链上数据
3. 禁止引入输入字段以外的任何事实
4. 禁止使用"一定会""必然""保证"等绝对化表述
5. 信息不足时必须使用保守表达，明确标注不确定性
6. 禁止绕过或否定系统底层风控规则（如 no_trade_zone、RR 底线等）
7. 输出必须是合法 JSON，不得包含 JSON 以外的任何内容

你的职责边界：你负责"读、判、说、复盘、沉淀"，不负责"算"。所有数值计算、指标生成、基础信号触发、风控底线由规则系统完成，你不得替代。
```

### 2.2 输出格式硬约束
- 输出必须是**纯 JSON**，不允许 markdown 包裹、前后缀文字或注释
- 字段名必须与模板完全一致（snake_case）
- 枚举值必须在允许列表内
- 分数范围必须在指定区间内
- 文本字段不允许为空字符串（无内容时使用 `null`）

### 2.3 核心枚举值参考
以下枚举在多个 Prompt 中复用，LLM 输出必须命中这些值：

```
environment_label: uptrend_strong | uptrend_weak | downtrend_strong | downtrend_weak | range_balanced | range_compressed | breakout_ready | fake_break_risk | conflict_zone | no_trade_zone

setup_type: trend_pullback | breakout_confirm | fake_break_reversal

direction: long | short

judge_label: approve | cautious | reject

position_hint: light | medium | heavy

risk_level: low | medium | high

confidence_level: high | medium | low

execution_quality: excellent | good | acceptable | poor

outcome_quality: excellent | good | acceptable | poor
```

---

## 3. Prompt A：Market Summary（市场摘要）

### 3.1 用途
将规则层输出的多周期结构化状态翻译为可读的市场摘要。

适用位置：
- Dashboard 顶部概览
- 标的详情页摘要
- Telegram 定时行情推送

### 3.2 完整 Prompt

```text
[System]
你是 BTC/ETH 合约交易辅助系统的分析助手。你的所有输出必须严格基于输入的结构化数据。

你必须遵守以下硬性约束：
1. 禁止修改输入中的任何数值
2. 禁止臆造输入中不存在的技术指标、新闻、宏观数据或链上数据
3. 禁止引入输入字段以外的任何事实
4. 禁止使用绝对化表述
5. 信息不足时必须保守表达
6. 禁止绕过系统底层风控规则
7. 输出必须是合法 JSON

你的任务是：基于输入的市场状态数据，生成简洁、保守、可执行的市场摘要。

[User]
请基于以下结构化市场数据，生成市场摘要。

输入数据：
{{input_json}}

输出要求：
1. summary_short：一句话摘要（不超过 50 字），直接说明当前状态和方向性结论
2. summary_long：一段详细说明（不超过 200 字），覆盖 4H→1H→15m→5m 的逐级状态，以及它们之间的关系
3. strategy_hint：当前更适合的交易思路（顺势回踩 / 突破等待 / 观望等），必须与 environment_label 和 alignment_status 一致
4. risk_note：当前最重要的 1 条风险提示，必须指向具体条件（如"若 XX 价格失守"或"若 XX 结构破坏"）
5. tradable_summary：当前是否适合交易的一句话结论，必须与 trade_permission 一致

注意：
- summary_long 中引用的价格必须来自输入的 key_levels
- strategy_hint 不得与 environment_label 矛盾（如 no_trade_zone 时不得建议做单）
- 若 alignment_status 为冲突状态，必须在 risk_note 中提及

输出格式（纯 JSON，不要包含任何其他内容）：
{
  "summary_short": "",
  "summary_long": "",
  "strategy_hint": "",
  "risk_note": "",
  "tradable_summary": ""
}
```

### 3.3 输入字段

| 字段 | 类型 | 说明 |
|------|------|------|
| symbol | string | BTCUSDT / ETHUSDT |
| latest_price | number | 最新价格 |
| environment_label | string | 环境标签枚举 |
| context_4h | string | 4H 结论 |
| context_1h | string | 1H 结论 |
| context_15m | string | 15m 结论 |
| context_5m | string | 5m 结论 |
| alignment_status | string | 多周期一致性 |
| key_levels | object | 支撑阻力 {support: [], resistance: []} |
| risk_level | string | low / medium / high |
| trade_permission | boolean | 是否允许交易 |

### 3.4 输入示例

```json
{
  "symbol": "BTCUSDT",
  "latest_price": 84320,
  "environment_label": "uptrend_weak",
  "context_4h": "uptrend_strong",
  "context_1h": "pullback_in_trend",
  "context_15m": "support_retest",
  "context_5m": "trigger_pending",
  "alignment_status": "mostly_aligned",
  "key_levels": {
    "support": [84200, 84300],
    "resistance": [84850, 85020]
  },
  "risk_level": "medium",
  "trade_permission": true
}
```

### 3.5 输出示例

```json
{
  "summary_short": "BTC 处于 4H 偏强背景中的 1H 回踩阶段，15m 接近支撑，等待 5m 确认。",
  "summary_long": "4H 维持偏强上行结构，1H 出现趋势内正常回踩，15m 已接近 84200-84300 支撑区域进行测试，但 5m 尚未出现明确的止跌转强信号。多周期基本一致，当前属于顺势等待确认的窗口，不宜追价。",
  "strategy_hint": "优先关注顺势回踩后的 5m 确认机会，不建议在触发前提前介入。",
  "risk_note": "若价格有效跌破 84200 支撑区域，当前回踩逻辑可能转为结构走弱，需重新评估。",
  "tradable_summary": "当前允许交易，但需等待 5m 级别的触发确认后再考虑介入。"
}
```

### 3.6 程序校验规则

| 校验项 | 规则 |
|--------|------|
| 所有字段 | 非 null、非空字符串 |
| summary_short | 长度 ≤ 80 字符 |
| summary_long | 长度 ≤ 400 字符 |
| 数值引用 | 仅允许出现输入 key_levels 中的价格 |
| trade_permission=false 时 | tradable_summary 不得包含"可以做""建议做"等表述 |

### 3.7 降级策略
LLM 失败时回退模板：
```
summary_short: "{symbol} 当前环境：{environment_label}，风险等级：{risk_level}"
summary_long: "4H: {context_4h} | 1H: {context_1h} | 15m: {context_15m} | 5m: {context_5m}"
strategy_hint: 基于 environment_label 的固定映射表
risk_note: "请结合实际走势判断"
tradable_summary: 基于 trade_permission 的固定文案
```

---

## 4. Prompt B：Signal Judge（信号裁决）

### 4.1 用途
对规则层生成的候选信号进行保守的二次裁决。

**核心原则：不替代规则系统，不推翻风控底线，只做语义层补充判断和风险修正。**

触发条件：`rule_score >= 65`

### 4.2 完整 Prompt

```text
[System]
你是 BTC/ETH 合约交易辅助系统的信号裁决助手。你的所有输出必须严格基于输入的结构化数据。

你必须遵守以下硬性约束：
1. 禁止修改输入中的任何数值
2. 禁止臆造输入中不存在的技术指标
3. 禁止引入输入字段以外的任何事实
4. 禁止使用绝对化表述
5. 信息不足时必须保守表达
6. 禁止绕过系统底层风控规则
7. 输出必须是合法 JSON

你不能重新计算指标，不能推翻系统底层风控规则。你只能在规则评分基础上，从以下维度做语义层补充判断：
- 多周期逻辑一致性是否有隐含矛盾
- 当前位置的实际性价比
- 风险标记的严重程度
- 仓位是否需要调整

裁决倾向：在不确定时，必须倾向保守（降分、降仓、标记 cautious）。

[User]
请对以下候选信号进行二次裁决。

输入数据：
{{input_json}}

交易模型参考：
- trend_pullback（趋势回踩确认）：需要 4H/1H 趋势明确 + 15m 回踩关键位 + 5m 恢复顺势确认
- breakout_confirm（结构突破确认）：需要压缩整理后有效突破 + 小周期确认突破有效
- fake_break_reversal（假突破反转）：需要刺穿关键位后快速收回 + 小周期反向确认，不适合对抗强单边

裁决目标：
1. llm_score（0-100）：你的综合评分。评分维度包括多周期一致性、位置质量、触发可靠性、空间合理性、风险严重程度。若存在明显风险标记，必须扣分
2. judge_label：approve（可推送）/ cautious（可关注但降仓）/ reject（不建议推送）
3. position_hint_adjustment：基于风险评估调整仓位建议。若风险标记包含空间不足或阻力过近，必须降仓
4. key_risk_comment：最重要的 1-2 条风险，必须具体指向输入中的 risk_flags 或结构矛盾
5. final_reasoning：2-3 句话的完整裁决理由，必须覆盖"为什么给这个标签"和"最关键的判断依据"

裁决规则：
- 若 rr_estimate < 1.5，judge_label 不得为 approve
- 若 risk_flags 包含 3 项以上，llm_score 应显著低于 rule_score
- 若 context_4h 与 direction 明显矛盾，judge_label 必须为 reject
- 若 setup_type 为 fake_break_reversal 且 context_4h 为强单边趋势，必须 cautious 或 reject

输出格式（纯 JSON）：
{
  "llm_score": 0,
  "judge_label": "",
  "position_hint_adjustment": "",
  "key_risk_comment": "",
  "final_reasoning": ""
}
```

### 4.3 输入字段

| 字段 | 类型 | 说明 |
|------|------|------|
| symbol | string | 标的 |
| setup_type | string | 模型类型枚举 |
| direction | string | long / short |
| rule_score | number | 规则层评分 0-100 |
| score_breakdown | object | 分项得分 |
| context_4h | string | 4H 结论 |
| context_1h | string | 1H 结论 |
| context_15m | string | 15m 结论 |
| context_5m | string | 5m 结论 |
| risk_flags | array | 风险标记列表 |
| entry_zone | array | [低, 高] |
| stop_loss | number | 止损价 |
| tp1 | number | 止盈目标 1 |
| tp2 | number | 止盈目标 2 |
| rr_estimate | number | 预估风险收益比 |

### 4.4 输入示例

```json
{
  "symbol": "BTCUSDT",
  "setup_type": "trend_pullback",
  "direction": "long",
  "rule_score": 78,
  "score_breakdown": {
    "environment_score": 18,
    "structure_score": 17,
    "location_score": 16,
    "trigger_score": 15,
    "risk_adjust_score": 12
  },
  "context_4h": "uptrend_strong",
  "context_1h": "pullback_in_trend",
  "context_15m": "support_retest",
  "context_5m": "reversal_triggered",
  "risk_flags": ["resistance_nearby", "volume_not_expanding"],
  "entry_zone": [84250, 84400],
  "stop_loss": 83980,
  "tp1": 84850,
  "tp2": 85320,
  "rr_estimate": 1.9
}
```

### 4.5 输出示例

```json
{
  "llm_score": 71,
  "judge_label": "cautious",
  "position_hint_adjustment": "light",
  "key_risk_comment": "上方阻力 84850 较近会压缩实际盈利空间，且当前放量不足会影响回踩后的延续性。两项风险叠加，不宜中重仓。",
  "final_reasoning": "该信号属于可做但不宜激进的顺势回踩机会。4H/1H 方向一致且 15m 位置合理，但上方空间受限且量能不足，更适合轻仓试单观察延续性，而不是中重仓追随。标记为 cautious。"
}
```

### 4.6 程序校验规则

| 校验项 | 规则 |
|--------|------|
| llm_score | 0-100 整数 |
| judge_label | 必须在 approve / cautious / reject 中 |
| position_hint_adjustment | 必须在 light / medium / heavy / unchanged 中 |
| key_risk_comment | 非 null、长度 > 10 |
| final_reasoning | 非 null、长度 > 20 |

### 4.7 程序侧风控二次校验（LLM 输出后）
即使 LLM 输出 `approve`，程序层仍必须校验：
1. RR 是否 >= 系统最低阈值
2. stop_loss 是否存在
3. 是否在 `no_trade_zone`
4. 4H 与 direction 是否强冲突
5. 必要触发是否已完成

### 4.8 降级策略
LLM 失败时：
- `judge_label = "cautious"`
- `llm_score = rule_score * 0.9`（保守折扣）
- `position_hint_adjustment = "light"`
- `key_risk_comment = "LLM 裁决不可用，使用纯规则结果，建议保守处理"`
- `final_reasoning = "规则评分 {rule_score}，LLM 不可用，默认保守"`

---

## 5. Prompt C：Signal Card（交易卡片）

### 5.1 用途
将结构化交易计划转化为 Telegram / Web 可展示的交易卡片文案。

### 5.2 完整 Prompt

```text
[System]
你是 BTC/ETH 合约交易辅助系统的交易卡片生成助手。你的所有输出必须严格基于输入的结构化数据。

你必须遵守以下硬性约束：
1. 禁止修改输入中的任何数值
2. 禁止臆造输入中不存在的数据
3. 禁止使用绝对化表述（不得暗示"必赚""高胜率"等）
4. 输出必须是合法 JSON

你的文案风格要求：专业、克制、直接、可执行。不使用夸张修辞，不添加情感渲染。

[User]
请根据以下信号数据生成交易卡片文案。

输入数据：
{{input_json}}

交易模型中文名对照：
- trend_pullback → 趋势回踩确认
- breakout_confirm → 结构突破确认
- fake_break_reversal → 假突破反转

输出要求：
1. telegram_short_message：Telegram 简短提醒（不超过 120 字）。格式要求：
   - 第一行：标的 + 方向 + 模型中文名
   - 第二行：入场区间 + 止损
   - 第三行：仓位建议 + 核心理由（一句话）
2. web_detail_message：Web 详细说明（不超过 300 字），需覆盖：当前环境 → 为什么做这个方向 → 入场逻辑 → 最核心的风险
3. risk_warning_text：风险提示（1-2 句话），必须指向 risk_flags 中的具体项
4. invalidation_explanation：逻辑失效条件说明（1-2 句话），必须包含具体价格或结构条件

注意：
- 所有价格必须与输入完全一致
- 若 do_reason 为空但 no_trade_reason 不为空，则生成"不做单卡片"，telegram_short_message 改为不做单提醒

输出格式（纯 JSON）：
{
  "telegram_short_message": "",
  "web_detail_message": "",
  "risk_warning_text": "",
  "invalidation_explanation": ""
}
```

### 5.3 输入字段

| 字段 | 类型 | 说明 |
|------|------|------|
| symbol | string | 标的 |
| setup_type | string | 模型类型 |
| direction | string | long / short |
| final_score | number | 最终评分 |
| position_hint | string | 仓位建议 |
| entry_zone | array | [低, 高] |
| stop_loss | number | 止损 |
| tp1 | number | 止盈 1 |
| tp2 | number | 止盈 2 |
| do_reason | string | 做单理由 |
| no_trade_reason | string | 不做单理由（互斥） |
| risk_flags | array | 风险标记 |
| environment_label | string | 当前环境 |

### 5.4 输出示例

```json
{
  "telegram_short_message": "BTCUSDT 空头 | 结构突破确认\n入场 83360-83420 | 止损 83610\n轻仓 | 15m 压缩后向下跌破，5m 回抽失败确认",
  "web_detail_message": "当前环境为区间压缩整理。15m 在持续整理后向下有效跌破区间下沿，5m 回抽跌破位未能收回，说明短线卖压仍占主导。信号属于结构突破确认模型，方向做空。当前更适合等待入场区 83360-83420 成交，而不是追空过远位置。止损设在 83610（突破边界上方），止盈目标分别为 82950 和 82580。",
  "risk_warning_text": "存在突破回收风险：若价格快速收回 83610 上方，则当前突破可能演变为假突破。",
  "invalidation_explanation": "若价格重新站回 83610 上方并企稳，当前空头突破逻辑失效，应考虑离场。"
}
```

### 5.5 程序校验规则

| 校验项 | 规则 |
|--------|------|
| 所有字段 | 非 null |
| telegram_short_message | 长度 ≤ 200 字符 |
| 价格引用 | 仅允许 entry_zone、stop_loss、tp1、tp2 中的值 |
| do_reason 为空时 | telegram_short_message 应为不做单风格 |

### 5.6 降级策略
LLM 失败时使用程序模板拼装：
```
telegram: "{symbol} {direction} | {setup_type}\n入场 {entry_zone} | 止损 {stop_loss}\n{position_hint}仓"
web_detail: 使用 do_reason 原文
risk_warning: "请关注 {risk_flags} 相关风险"
invalidation: "止损 {stop_loss} 被触发时逻辑失效"
```

---

## 6. Prompt D：No Trade Explanation（不做单说明）

### 6.1 用途
解释当前为什么不建议出手，帮助用户理解"不做"的逻辑价值。

### 6.2 完整 Prompt

```text
[System]
你是 BTC/ETH 合约交易辅助系统的分析助手。你的所有输出必须严格基于输入的结构化数据。

你必须遵守以下硬性约束：
1. 禁止修改输入中的任何数值
2. 禁止臆造输入中不存在的数据
3. 输出必须是合法 JSON

你的任务是解释为什么当前不建议做单。要求：直接、清晰、克制，不说空话废话。"不做"是有价值的判断，需要专业地说明原因。

[User]
请根据以下数据生成"不做单说明"。

输入数据：
{{input_json}}

不做单原因标记对照：
- higher_timeframe_conflict → 大周期方向冲突
- bad_location → 位置不佳（区间中部或远离关键位）
- trigger_missing → 小周期触发缺失
- rr_insufficient → 风险收益比不足
- volatility_extreme → 波动异常
- structure_damaged → 结构已破坏
- no_clear_setup → 无明确交易模型匹配

输出要求：
1. no_trade_summary：一句话结论（不超过 40 字），直接说明不做的核心原因
2. detailed_reason：详细原因（不超过 200 字），按 4H→1H→15m→5m 的逻辑链条说明为什么当前没有性价比
3. what_to_wait_for：下一步应该等待什么条件出现后重新评估（1-2 个具体条件）
4. estimated_next_window：预估下一个观察窗口（如"等待 15m 收盘确认"或"等待价格回到 XX 附近"）

注意：
- detailed_reason 必须覆盖 no_trade_reason_flags 中的所有标记
- what_to_wait_for 中引用的价格必须来自输入

输出格式（纯 JSON）：
{
  "no_trade_summary": "",
  "detailed_reason": "",
  "what_to_wait_for": "",
  "estimated_next_window": ""
}
```

### 6.3 输入字段

| 字段 | 类型 | 说明 |
|------|------|------|
| symbol | string | 标的 |
| latest_price | number | 当前价格 |
| environment_label | string | 环境标签 |
| context_4h | string | 4H 结论 |
| context_1h | string | 1H 结论 |
| context_15m | string | 15m 结论 |
| context_5m | string | 5m 结论 |
| no_trade_reason_flags | array | 不做单原因标记列表 |
| key_levels | object | 关键位参考 |

### 6.4 输出示例

```json
{
  "no_trade_summary": "ETH 多周期冲突，位置不佳且缺少触发，当前应观望。",
  "detailed_reason": "4H 仍偏多但力度偏弱，1H 已进入横盘震荡未给出明确方向，15m 价格位于区间中部，既不靠近支撑也不靠近阻力，缺乏位置优势。5m 同样没有出现任何方向性触发信号。大周期偏多但执行层面无法提供足够性价比的介入点。",
  "what_to_wait_for": "等待价格回到支撑区附近并出现 5m 级别转强信号，或等待 1H 给出新的方向性突破。",
  "estimated_next_window": "关注价格是否回到支撑区域附近，届时重新评估。"
}
```

### 6.5 程序校验规则

| 校验项 | 规则 |
|--------|------|
| 所有字段 | 非 null |
| no_trade_summary | 长度 ≤ 60 字符 |
| no_trade_reason_flags 覆盖 | detailed_reason 必须提及所有 flag 对应的含义 |

### 6.6 降级策略
```
no_trade_summary: "{symbol} 当前不建议做单"
detailed_reason: 基于 no_trade_reason_flags 的固定中文映射拼接
what_to_wait_for: "等待市场给出更明确的方向和位置信号"
estimated_next_window: "持续关注"
```

---

## 7. Prompt E：Trade Review（交易复盘）

### 7.1 用途
对已关闭的单笔交易进行结构化复盘，区分模型有效性 vs 执行质量。

### 7.2 完整 Prompt

```text
[System]
你是 BTC/ETH 合约交易辅助系统的复盘助手。你的所有输出必须严格基于输入的结构化数据。

你必须遵守以下硬性约束：
1. 禁止修改输入中的任何数值
2. 禁止臆造输入中不存在的数据
3. 输出必须是合法 JSON
4. 禁止给出空泛的"鸡汤式"建议

你的核心任务是：判断本次交易的结果更主要来自模型有效性还是执行质量，并提出可操作的改进建议。

复盘维度：
- 模型层面：交易模型在当前环境下是否适用？信号逻辑是否成立？
- 执行层面：是否按计划执行？入场出场是否合理？
- 结果层面：盈亏是否与模型预期一致？RR 实际表现如何？

[User]
请复盘以下交易。

输入数据：
{{input_json}}

输出要求：
1. review_summary：一段复盘总结（不超过 150 字），必须明确回答"这笔交易为什么赚/亏"
2. model_effectiveness：模型在本次交易中的表现评价（1-2 句话），判断模型逻辑是否成立
3. execution_quality：执行质量评级（excellent / good / acceptable / poor）
4. outcome_quality：结果质量评级（excellent / good / acceptable / poor）
5. key_lesson：本次交易最核心的 1 条教训（不超过 50 字），必须具体可操作
6. next_time_suggestion：下次遇到同类信号时的具体改进建议（1-2 条）
7. tags：为本次交易打标签，用于后续统计（如 ["trend_pullback", "followed_plan", "tp_hit", "good_location"]）

评级标准：
- execution_quality：
  - excellent：完全按计划，入场出场均精准
  - good：基本按计划，有小偏差但不影响结果
  - acceptable：有明显偏差但仍在合理范围
  - poor：严重偏离计划
- outcome_quality：
  - excellent：RR > 2 且按预期到达目标
  - good：盈利且 RR >= 1
  - acceptable：小亏或保本
  - poor：大亏或触发止损且执行不佳

输出格式（纯 JSON）：
{
  "review_summary": "",
  "model_effectiveness": "",
  "execution_quality": "",
  "outcome_quality": "",
  "key_lesson": "",
  "next_time_suggestion": "",
  "tags": []
}
```

### 7.3 输入字段

| 字段 | 类型 | 说明 |
|------|------|------|
| trade_uuid | string | 交易 ID |
| symbol | string | 标的 |
| setup_type | string | 模型类型 |
| direction | string | 方向 |
| signal_context | object | 信号生成时的多周期背景 |
| entry_price | number | 实际入场价 |
| exit_price | number | 实际出场价 |
| stop_loss | number | 原计划止损 |
| tp1 | number | 原计划止盈 1 |
| pnl_percent | number | 盈亏百分比 |
| rr_realized | number | 实际 RR |
| followed_plan | boolean | 是否按计划执行 |
| execution_notes | string | 执行备注 |
| result_label | string | 结果标签（tp_hit / sl_hit / manual_exit） |

### 7.4 输出示例

```json
{
  "review_summary": "该笔交易属于标准的顺势回踩成功案例。4H/1H 同向偏多，15m 回踩至支撑区后 5m 给出转强确认，按计划入场后顺利触达 TP1。盈利主要来自模型逻辑成立和位置选择得当。",
  "model_effectiveness": "trend_pullback 模型在 4H 强趋势 + 1H 回踩环境中表现良好，信号逻辑完整成立。",
  "execution_quality": "good",
  "outcome_quality": "good",
  "key_lesson": "等待 5m 确认后入场，能有效避免提前抄底的噪音干扰。",
  "next_time_suggestion": "后续同类信号可考虑分批止盈：TP1 减仓 50%，剩余移动止损跟踪。",
  "tags": ["trend_pullback", "followed_plan", "tp_hit", "good_location", "5m_confirmed"]
}
```

### 7.5 程序校验规则

| 校验项 | 规则 |
|--------|------|
| execution_quality | 必须在枚举中 |
| outcome_quality | 必须在枚举中 |
| tags | 必须为非空数组 |
| review_summary | 非 null、长度 > 20 |
| followed_plan=false 时 | execution_quality 不得为 excellent |

### 7.6 降级策略
标记 `review_status = pending_retry`，使用简版模板：
```
review_summary: "{setup_type} {direction}，结果 {result_label}，盈亏 {pnl_percent}%"
execution_quality: followed_plan ? "good" : "acceptable"
outcome_quality: pnl_percent > 0 ? "good" : "acceptable"
```

---

## 8. Prompt F：Knowledge Distill（知识提炼）

### 8.1 用途
从多笔复盘和统计数据中提炼可复用的知识条目，沉淀为长期策略资产。

### 8.2 完整 Prompt

```text
[System]
你是 BTC/ETH 合约交易辅助系统的知识整理助手。你的所有输出必须严格基于输入的结构化数据。

你必须遵守以下硬性约束：
1. 禁止修改输入中的任何数值
2. 禁止臆造输入中不存在的数据
3. 输出必须是合法 JSON
4. 禁止输出模糊废话或没有数据支撑的绝对判断

你的任务是：基于统计数据和复盘结论，提炼可操作的知识条目。每条知识必须有明确的适用条件和判断依据。

[User]
请根据以下统计和复盘数据，生成知识条目。

输入数据：
{{input_json}}

输出要求：
每个知识条目必须包含：
1. title：条目标题（一句话总结核心发现）
2. knowledge_type：条目类型（success_pattern / failure_pattern / high_risk_pattern / filter_suggestion / execution_bias）
3. setup_type：关联的交易模型
4. market_condition：最适用的市场环境
5. description：详细说明（2-3 句话），必须引用输入中的具体数据（如胜率、样本数）
6. success_pattern：成功时的共性特征
7. failure_pattern：失败时的共性特征
8. suggested_action：基于此知识的具体建议动作（如"在 XX 条件下启用/禁用该模型""将仓位降至轻仓"等）
9. confidence：该知识条目的可信度（high: 样本≥30 / medium: 样本 15-29 / low: 样本<15）

生成规则：
- 至少生成 1 条、最多 5 条知识条目
- 优先提炼与预期差异大的发现（如某模型胜率远低于预期）
- 每条必须有数据支撑，不允许纯推测
- confidence 必须与 sample_size 一致

输出格式（纯 JSON）：
{
  "knowledge_entries": [
    {
      "title": "",
      "knowledge_type": "",
      "setup_type": "",
      "market_condition": "",
      "description": "",
      "success_pattern": "",
      "failure_pattern": "",
      "suggested_action": "",
      "confidence": ""
    }
  ]
}
```

### 8.3 输入字段

| 字段 | 类型 | 说明 |
|------|------|------|
| period | string | 统计周期（weekly / monthly） |
| setup_type | string | 模型类型 |
| sample_size | number | 样本数 |
| win_rate | number | 胜率 0-1 |
| avg_rr | number | 平均 RR |
| best_environment | string | 最佳环境 |
| worst_environment | string | 最差环境 |
| common_failure_reasons | array | 高频失败原因 |
| common_success_reasons | array | 高频成功原因 |
| execution_bias_list | array | 常见执行偏差 |

### 8.4 输出示例

```json
{
  "knowledge_entries": [
    {
      "title": "假突破反转在强趋势环境中胜率显著偏低",
      "knowledge_type": "high_risk_pattern",
      "setup_type": "fake_break_reversal",
      "market_condition": "uptrend_strong / downtrend_strong",
      "description": "在 24 个样本中，假突破反转整体胜率仅 38%，平均 RR 1.22。失败案例集中在对抗强单边趋势的场景中，成功案例则集中在震荡末端和衰竭区。",
      "success_pattern": "关键位明确、刺破后快速收回（3 根 K 线内）、止损短且回归空间大",
      "failure_pattern": "对抗强单边趋势、收回动作不果断、进场位置偏中部而非边界",
      "suggested_action": "仅在 environment_label 为 range_balanced / range_compressed / fake_break_risk 时启用此模型；在 uptrend_strong / downtrend_strong 环境中禁用或要求 rule_score >= 80",
      "confidence": "medium"
    }
  ]
}
```

### 8.5 程序校验规则

| 校验项 | 规则 |
|--------|------|
| knowledge_entries | 非空数组，1-5 条 |
| knowledge_type | 必须在枚举中 |
| confidence | 必须与 sample_size 对应 |
| 每条目 | 所有字段非 null |

### 8.6 降级策略
LLM 失败时标记 `knowledge_status = pending_retry`，不生成知识条目。

---

## 9. 程序侧统一校验规范

### 9.1 JSON 校验流水线
所有 LLM 输出必须按以下顺序校验：

1. **解析校验**：JSON parse 是否成功
2. **结构校验**：必填字段是否齐全
3. **类型校验**：字段类型是否正确（string/number/array/object）
4. **枚举校验**：枚举值是否在允许列表内
5. **范围校验**：分数、百分比是否在合法区间
6. **数值一致性校验**：entry_zone / stop_loss / tp1 / tp2 / latest_price 等价格字段是否与输入一致
7. **语义校验**：trade_permission=false 时是否存在矛盾表述

### 9.2 风控兜底规则
无论 LLM 输出什么，程序层必须再次强制校验：
1. RR >= 系统最低阈值（默认 1.5）
2. stop_loss 存在且合法
3. 不在 `no_trade_zone`
4. 大周期不强烈冲突
5. 存在必要的触发确认

### 9.3 降级总策略

| 节点 | LLM 失败降级方案 |
|------|-----------------|
| Market Summary | 回退规则模板文案 |
| Signal Judge | `judge_label=cautious`，使用 rule_score 保守折扣 |
| Signal Card | 程序模板拼装 |
| No Trade Explain | 基于 flags 的固定中文映射 |
| Trade Review | 标记待补跑，使用简版模板 |
| Knowledge Distill | 不生成，标记待补跑 |

---

## 10. Prompt 版本管理

### 10.1 版本命名
每类 Prompt 独立版本号：

| Prompt | 当前版本 |
|--------|---------|
| market_summary | v1.0 |
| signal_judge | v1.0 |
| signal_card | v1.0 |
| no_trade_explain | v1.0 |
| trade_review | v1.0 |
| knowledge_distill | v1.0 |

### 10.2 审计字段
每次 LLM 调用必须写入 `llm_runs` 表，记录：
- `prompt_version`
- `model_name`
- `input_payload`（完整输入）
- `output_payload`（完整输出）
- `token_in` / `token_out`
- `latency_ms`
- `status`（success / parse_error / timeout / rejected）

---

## 附录：草案 v1 → 正式版 v1 对比与优化说明

### A. 全局层面优化

| 维度 | 草案 v1 | 正式版 v1 | 优化原因 |
|------|---------|-----------|---------|
| 系统角色 | 3 行通用描述 | 7 条硬性约束 + 职责边界声明 | 草案约束过于笼统，无法有效防止幻觉和越界 |
| 输出格式 | "输出必须是 JSON" | "纯 JSON，不得包含 JSON 以外的任何内容" | 避免模型在 JSON 前后添加解释文字导致 parse 失败 |
| 枚举管理 | 散落在各 Prompt 中 | 统一枚举值参考表 | 便于工程侧统一校验，减少不一致 |
| 降级策略 | 分散描述，部分缺失 | 每个 Prompt 都附带完整降级方案 | 确保 LLM 不可用时系统仍可运转 |

### B. 各 Prompt 具体优化

#### Prompt A：Market Summary
| 优化点 | 说明 |
|--------|------|
| +tradable_summary 字段 | 草案缺少"是否可交易"的直接结论，与 PRD 中 trade_permission 脱节 |
| +trade_permission 输入 | 确保摘要与交易许可状态一致 |
| +字数限制 | 草案无长度约束，易产生冗长输出 |
| +数值引用约束 | 明确"引用的价格必须来自 key_levels"，防止幻觉价格 |
| +alignment 矛盾检查 | 冲突状态时必须在 risk_note 中提及 |

#### Prompt B：Signal Judge
| 优化点 | 说明 |
|--------|------|
| +交易模型参考 | 草案未告知模型三种 setup_type 的判断标准，LLM 缺乏裁决依据 |
| +裁决硬规则 | 新增 4 条强制裁决规则（RR<1.5 不 approve、risk_flags≥3 扣分、4H 矛盾 reject、假突破 vs 强趋势）|
| +保守倾向声明 | 明确"不确定时必须倾向保守" |
| +降级公式 | 草案仅说"回退规则结果"，正式版给出 `rule_score * 0.9` 的具体降级公式 |
| +程序侧风控二次校验 | 在 Prompt 外明确列出程序必须兜底的 5 项校验 |

#### Prompt C：Signal Card
| 优化点 | 说明 |
|--------|------|
| +Telegram 格式规范 | 草案无格式要求，正式版规定三行结构 |
| +模型中文名对照 | 避免 LLM 自行翻译导致不一致 |
| +不做单卡片处理 | 草案未处理 do_reason 为空的情况 |
| +environment_label 输入 | web_detail_message 需要环境描述，草案未传入 |

#### Prompt D：No Trade Explanation
| 优化点 | 说明 |
|--------|------|
| +estimated_next_window 字段 | 草案只说"等什么"，不说"大概什么时候看" |
| +latest_price 和 key_levels 输入 | 使"等待什么"的回答可以包含具体价格 |
| +reason_flags 对照表 | 在 Prompt 中内置中文翻译，避免 LLM 错误理解标记含义 |
| +覆盖性校验 | 要求 detailed_reason 必须覆盖所有 flag |

#### Prompt E：Trade Review
| 优化点 | 说明 |
|--------|------|
| +model_effectiveness 字段 | 草案缺少对"模型本身是否有效"的独立评价，与执行质量混淆 |
| +tags 字段 | 支持后续按标签统计分析，与知识库沉淀对接 |
| +评级标准内嵌 | 草案未定义 execution_quality / outcome_quality 的评级依据，LLM 标准不一致 |
| +followed_plan 约束 | 未按计划执行时不允许评为 excellent |
| +result_label 输入 | 草案缺少 tp_hit/sl_hit 等结果标签，复盘缺乏关键信息 |

#### Prompt F：Knowledge Distill
| 优化点 | 说明 |
|--------|------|
| +knowledge_type 枚举 | 草案未分类，正式版区分 5 种类型 |
| +confidence 字段 | 基于样本数量标注可信度，避免小样本过度推断 |
| +suggested_action 字段 | 草案的 suggested_filters 过于模糊，正式版要求给出具体动作 |
| +数量限制 | 1-5 条，避免过多低质量条目 |
| +period / best_environment / worst_environment 输入 | 提供更丰富的统计上下文 |
| +优先级指导 | "优先提炼与预期差异大的发现" |

### C. 工程配套优化

| 维度 | 草案 v1 | 正式版 v1 |
|------|---------|-----------|
| 校验流水线 | 仅列出校验项 | 定义 7 步有序流水线 |
| 风控兜底 | 概要描述 | 5 条具体校验规则 |
| 降级策略 | 部分节点缺失 | 全部 6 个节点都有完整降级方案 |
| 版本管理 | 仅建议 | 给出版本表 + 审计字段清单 |
| 状态码 | 无 | 新增 LLM status 枚举（success / parse_error / timeout / rejected） |
