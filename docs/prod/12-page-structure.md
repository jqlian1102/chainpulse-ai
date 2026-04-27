# 页面结构设计

## 1. 页面总览

| 页面 | 路由 | 优先级 | 说明 |
|------|------|--------|------|
| Dashboard 总览 | `/` | P0 | 系统入口，全局状态一目了然 |
| 标的详情 | `/symbol/[id]` | P0 | 单标的多周期深度分析 |
| 信号中心 | `/signals` | P0 | 所有信号的查询与管理 |
| 信号详情 | `/signals/[uuid]` | P0 | 单条信号完整信息 |
| 交易记录 | `/trades` | P0 | 交易执行记录与结果 |
| 复盘中心 | `/reviews` | P1 | 单笔复盘 + 周/月复盘 + 知识库 |
| 系统设置 | `/settings` | P0 | 分析参数、推送、LLM、风控配置 |

---

## 2. Dashboard 总览页

### 2.1 页面组成

- **环境卡片**（BTC / ETH 各一张）
  - 当前价格
  - 环境标签（`environment_label`）
  - 风险等级（`risk_level`）
  - 是否允许交易（`trade_permission`）
  - 禁止交易原因（若有）
- **统计面板**
  - 高优先级信号数量（当日 `final_score >= 80`）
  - 今日推送数量
  - 当前活跃信号数（`watching` / `triggered` / `entered`）
- **最近信号列表**
  - 最近 10 条信号，按创建时间倒序
  - 展示：标的、方向、模型、分数、状态

### 2.2 数据来源

| 区域 | API |
|------|-----|
| 环境卡片 | `GET /api/v1/analysis/environment/latest?symbol=` |
| 统计面板 | `GET /api/v1/signals?status=pushed&min_score=80` |
| 最近信号 | `GET /api/v1/signals?page_size=10` |

---

## 3. 标的详情页

### 3.1 页面组成

- **头部信息栏**
  - 当前价格 + 涨跌幅
  - 环境标签 + 风险等级
  - 交易许可状态
- **多周期分析面板**（4H / 1H / 15m / 5m 四列）
  - 每个周期展示：
    - Context 标签
    - EMA 排列方向
    - 关键指标（ATR、波动率、趋势斜率）
    - 结构摘要（structure_label、结构健康度）
    - 支撑/阻力区间
- **当前有效信号**
  - 该标的下 `watching` / `triggered` 状态的信号
- **状态变化时间线**
  - 环境切换历史记录

### 3.2 数据来源

| 区域 | API |
|------|-----|
| 指标快照 | `GET /api/v1/analysis/indicators/latest?symbol=&timeframe=` |
| 结构快照 | `GET /api/v1/analysis/structure/latest?symbol=&timeframe=` |
| 环境快照 | `GET /api/v1/analysis/environment/latest?symbol=` |
| 市场摘要 | `GET /api/v1/analysis/summary/latest?symbol=` |
| 有效信号 | `GET /api/v1/signals?symbol=&status=watching,triggered` |

---

## 4. 信号中心页

### 4.1 筛选条件

| 筛选项 | 类型 | 选项 |
|--------|------|------|
| 标的 | 下拉 | BTCUSDT / ETHUSDT / 全部 |
| 方向 | 下拉 | long / short / 全部 |
| 模型 | 下拉 | trend_pullback / breakout_confirm / fake_break_reversal / 全部 |
| 分数区间 | 范围滑块 | 0-100 |
| 状态分组 | Tab | 活跃中 / 已完成 / 已失效 / 待处理 |

### 4.2 状态分组定义

| 分组 | 包含状态 |
|------|---------|
| 活跃中 | `watching`, `triggered`, `entered` |
| 已完成 | `tp_hit`, `sl_hit`, `manual_exit` |
| 已失效 | `invalidated`, `expired`, `user_skipped` |
| 待处理 | `created`, `scored`, `judged`, `pushed` |

### 4.3 列表字段

创建时间 | 标的 | 方向 | 模型 | 规则分 | LLM 分 | 最终分 | 仓位建议 | 状态

### 4.4 数据来源

```
GET /api/v1/signals?symbol=&setup_type=&direction=&status=&min_score=&max_score=&page=&page_size=
```

---

## 5. 信号详情页

### 5.1 页面组成

- **基本信息卡片**
  - 标的、方向、模型类型、环境标签
  - 多周期 context（4H / 1H / 15m / 5m）
  - 对齐状态（alignment_status）
- **评分区域**
  - 规则分（rule_score）+ LLM 分（llm_score）= 最终分（final_score）
  - 分项得分条形图（每个维度的得分 / 满分）
  - 评分来源标注（rule / llm）
- **交易计划**
  - 入场区间（entry_zone_low ~ entry_zone_high）
  - 止损位（stop_loss）
  - 止盈 1 / 止盈 2（take_profit_1 / take_profit_2）
  - 预估 RR（rr_estimate）
  - 仓位建议（position_hint）
  - 信号失效条件
- **解释区域**
  - 做单理由（do_reason）
  - 不做单理由（no_trade_reason）—— 仅当存在时展示
  - 风险标记（risk_flags）
- **生命周期时间线**
  - 按时间顺序展示所有 `signal_events`
  - 每条包含：时间戳、状态变化（from → to）、关键数据

### 5.2 用户操作

| 操作 | API | 条件 |
|------|-----|------|
| 跳过信号 | `PATCH /api/v1/signals/:uuid/skip` | 状态为 `watching` |
| 确认入场 | `POST /api/v1/trades`（关联 signal_uuid） | 状态为 `triggered` |

### 5.3 数据来源

| 区域 | API |
|------|-----|
| 信号详情 | `GET /api/v1/signals/:signal_uuid` |
| 生命周期 | `GET /api/v1/signals/:signal_uuid/events` |

---

## 6. 交易记录页

### 6.1 列表字段

交易时间 | 标的 | 方向 | 入场价 | 出场价 | 盈亏金额 | 盈亏% | 实际 RR | 结果标签 | 是否按计划

### 6.2 筛选条件

- 标的（BTCUSDT / ETHUSDT / 全部）
- 结果标签（tp_hit / sl_hit / manual_exit / 全部）
- 时间范围

### 6.3 数据来源

```
GET /api/v1/trades?symbol=&result_label=&page=&page_size=
```

---

## 7. 复盘中心页

### 7.1 Tab 结构

| Tab | 内容 |
|-----|------|
| 单笔复盘 | 每笔交易的 AI 复盘结果 |
| 周/月复盘 | 周期性汇总分析 |
| 知识库 | 沉淀的策略知识条目 |

### 7.2 单笔复盘卡片

- 交易基本信息（标的、方向、盈亏）
- 执行质量评级（execution_quality）
- 结果质量评级（outcome_quality）
- AI 摘要（ai_summary）
- 关键教训（key_lesson）
- 改进建议（improvement_suggestions）

### 7.3 周/月复盘卡片

- 复盘周期（period_start ~ period_end）
- 总交易笔数、胜率、平均 RR
- 最佳/最差模型
- 高风险模式
- 执行偏差分析

### 7.4 知识库列表

- 知识类型（knowledge_type）
- 适用模型（setup_type）
- 适用环境（market_condition）
- 标题 + 摘要
- 样本量 + 胜率
- 状态（is_active）

### 7.5 数据来源

| 区域 | API |
|------|-----|
| 单笔复盘 | `GET /api/v1/reviews/trade/:trade_uuid` |
| 周/月复盘 | `GET /api/v1/reviews/period?type=&start=&end=` |
| 知识库 | `GET /api/v1/knowledge?knowledge_type=&setup_type=&page=` |

---

## 8. 系统设置页

### 8.1 配置分组

| 分组 | 配置项 | 说明 |
|------|--------|------|
| 分析参数 | 激活标的列表 | `active_symbols` |
| | 激活周期列表 | `active_timeframes` |
| | 最低 RR 要求 | `min_rr` |
| | 推送最低分数 | `score_threshold_push` |
| | 信号有效时间（小时） | `signal_expire_hours` |
| 推送设置 | Telegram 开关 | `telegram_enabled` |
| | 推送频率控制 | 预留 |
| LLM 设置 | LLM 总开关 | `llm_enabled` |
| | 主模型 | `llm_primary_model` |
| | 备用模型 | `llm_backup_model` |
| 风控设置 | 禁止交易区策略 | 预留 |
| | 仓位上限 | 预留 |

### 8.2 数据来源

| 操作 | API |
|------|-----|
| 读取配置 | `GET /api/v1/settings` |
| 更新配置 | `PATCH /api/v1/settings` |

---

## 9. 通用 UI 组件

| 组件 | 用途 |
|------|------|
| EnvironmentCard | 环境状态卡片（Dashboard + 标的详情） |
| SignalTable | 信号列表表格（信号中心 + Dashboard） |
| ScoreBreakdown | 分项评分可视化（信号详情） |
| Timeline | 时间线组件（信号详情 + 标的详情） |
| TradeCard | 交易记录卡片（交易记录页） |
| ReviewCard | 复盘卡片（复盘中心） |
| FilterBar | 通用筛选栏 |
| Pagination | 分页组件 |
