# LLM 接入设计

## 1. 核心定位

**规则引擎负责"算"和"初判"，LLM 负责"读、裁、说、复盘、沉淀"。**

LLM 在系统中不是"交易决策核心引擎"，而是"高层理解与表达引擎"。

---

## 2. LLM 不参与的环节

以下任务不允许 LLM 参与：

| 任务 | 原因 |
|------|------|
| 数据采集 | 确定性工作，不需要语义理解 |
| 指标计算（EMA/ATR 等） | 必须可重复、可回测 |
| 基础结构识别（高低点/支撑阻力） | 适合规则化，需要统一标准 |
| 基础信号触发 | 必须强一致，不能漂移 |
| 风控底线 | 风控必须由程序兜底 |

---

## 3. LLM 参与的 6 个节点

| 节点 | 调用时机 | 模型建议 | 输入来源 | 输出去向 |
|------|---------|---------|---------|---------|
| Market Summary | 1H/4H K 线收盘 + 环境变化 | 小模型 | environment_snapshots | Dashboard / Telegram |
| Signal Judge | rule_score >= 65 | 强模型 | signal_candidates | signal_candidates.llm_score |
| Signal Card | 裁决通过后 | 小模型 | signal_candidates | alerts / Telegram |
| No Trade Explain | 不做单时 | 小模型 | environment_snapshots | Web / 条件性 Telegram |
| Trade Review | 交易关闭后（异步） | 强模型 | trade_executions | trade_reviews |
| Knowledge Distill | 周/月复盘聚合后（异步） | 强模型 | period_reviews | strategy_knowledge_base |

---

## 4. 三层架构

### 第一层：规则分析层（Python）
- 数据采集、指标计算、结构识别、模型识别、规则评分、风险过滤

### 第二层：LLM 理解层（NestJS → LLM API）
- 市场摘要、候选信号二次裁决、风险解释、交易卡片表达、不做单说明

### 第三层：LLM 复盘层（NestJS → BullMQ → LLM API）
- 单笔复盘、周/月复盘、知识库提炼、优化建议

---

## 5. LLM Adapter 层设计

### 5.1 接口定义

```typescript
interface LLMAdapter {
  chat(prompt: string, options: LLMOptions): Promise<LLMResponse>;
}

interface LLMOptions {
  model: string;            // 模型 ID
  temperature: number;      // 建议 0.1-0.3
  maxTokens: number;        // 输出 token 上限
  responseFormat: 'json';   // 强制 JSON
  timeout: number;          // 超时毫秒数，默认 30000
}

interface LLMResponse {
  content: string;          // 原始输出
  tokenIn: number;
  tokenOut: number;
  latencyMs: number;
}
```

### 5.2 模型配置建议

| 节点 | 主模型 | 备模型 | temperature | maxTokens |
|------|--------|--------|------------|-----------|
| Market Summary | claude-haiku | gpt-4o-mini | 0.2 | 500 |
| Signal Judge | claude-sonnet | gpt-4o | 0.1 | 500 |
| Signal Card | claude-haiku | gpt-4o-mini | 0.2 | 800 |
| No Trade Explain | claude-haiku | gpt-4o-mini | 0.2 | 400 |
| Trade Review | claude-sonnet | gpt-4o | 0.2 | 600 |
| Knowledge Distill | claude-sonnet | gpt-4o | 0.2 | 1000 |

### 5.3 自动降级逻辑

```
1. 调用主模型，超时 30s
   ├─ 成功 → 返回结果，记录 status=success
   └─ 失败 → 进入步骤 2

2. 切换备模型，超时 30s
   ├─ 成功 → 返回结果，记录 status=fallback
   └─ 失败 → 进入步骤 3

3. 执行降级策略（不调 LLM）
   └─ 记录 status=degraded
```

### 5.4 熔断机制
- 同一节点连续 3 次失败 → 触发熔断
- 熔断期间（默认 5 分钟）不再调用该节点 LLM，直接执行降级策略
- 熔断到期后自动恢复，先尝试一次调用（半开状态）

---

## 6. 各节点降级策略

| 节点 | 降级方案 |
|------|---------|
| Market Summary | 使用规则模板："{symbol} 当前环境：{environment_label}，风险等级：{risk_level}" |
| Signal Judge | `judge_label=cautious`，`llm_score=rule_score*0.9`，`position_hint=light` |
| Signal Card | 程序模板拼装："{symbol} {direction} \| {setup_type}\n入场 {entry_zone} \| 止损 {stop_loss}" |
| No Trade Explain | 基于 no_trade_reason_flags 的固定中文映射拼接 |
| Trade Review | 标记 `review_status=pending_retry`，使用简版模板 |
| Knowledge Distill | 不生成，标记待补跑 |

---

## 7. 输出校验

所有 LLM 输出必须经过 7 步校验流水线：

1. **解析校验**：JSON parse 是否成功
2. **结构校验**：必填字段是否齐全
3. **类型校验**：字段类型是否正确
4. **枚举校验**：枚举值是否在允许列表内
5. **范围校验**：分数是否在 0-100
6. **数值一致性校验**：价格字段是否与输入一致
7. **语义校验**：逻辑是否自洽（如 trade_permission=false 时不建议做单）

---

## 8. 成本控制

1. **仅高价值节点调用**：不对每根 K 线调用
2. **先规则过滤**：rule_score < 65 不走 LLM；no_trade_zone 不走 Signal Judge
3. **摘要缓存**：同一 symbol+timeframe+snapshot_time 不重复生成
4. **复盘异步**：复盘和知识提炼通过 BullMQ 异步执行，不占实时链路
5. **小模型优先**：摘要/卡片/不做单说明使用低成本模型

---

## 9. 调用审计

所有 LLM 调用写入 `llm_runs` 表，记录：
- `task_type`：节点类型
- `model_name`：实际使用的模型
- `prompt_version`：Prompt 版本号
- `input_payload` / `output_payload`：完整输入输出
- `token_in` / `token_out`：token 消耗
- `latency_ms`：响应时间
- `status`：success / parse_error / timeout / rejected / fallback / degraded

---

## 10. 接入顺序建议

### 第一阶段（风险低、收益高）
1. Market Summary
2. Signal Card
3. No Trade Explain

### 第二阶段（开始让 LLM 参与裁决）
4. Signal Judge
5. Trade Review

### 第三阶段（需要足够样本）
6. Knowledge Distill

Prompt 模板详见 [Prompt 模板正式版](09-prompt-templates.md)
