# 20 - 策略优化方案

> 版本: v1.0 | 日期: 2026-04-17 | 状态: 执行中

## 1. 现状诊断

### 1.1 核心问题

当前策略存在 **信号稀少** 和 **准确率/盈利空间不足** 两大问题。根因是策略采用了过多的串联硬门槛（`raise ValueError`），导致绝大多数市场状态无法产生信号，而少量通过的信号在入场精度和盈亏比计算上又存在缺陷。

### 1.2 信号通过率估算

以 Model A（trend_pullback）为例，信号必须连续通过 6 道门槛：

| # | 门槛条件 | 单项通过率 | 累计通过率 |
|---|---------|-----------|-----------|
| 1 | 4h + 1h EMA 完全对齐 (`trade_permission`) | ~35% | 35% |
| 2 | `strategy_bias == 'long'`（不支持做空） | ~50% | 17% |
| 3 | 1h `structure_health == 'healthy'` | ~70% | 12% |
| 4 | `distance_to_support <= 3.25 ATR` | ~40% | 5% |
| 5 | `breakout_status != 'breakout_confirmed'` | ~80% | 4% |
| 6 | 非 fake_breakdown 回收形态 | ~90% | **~3%** |

三个模型共享前两道最严格的门槛，且采用优先级串行（一个失败才尝试下一个），整体信号产出率极低。

### 1.3 六大具体问题

#### 问题 1: 环境判断过于二元化（最致命）

**文件**: `environment.py:18-38`

4h 和 1h 必须同时满足 `EMA21 > EMA55 > EMA100` 才判定为上升趋势。任何偏差 = `conflict_zone` = `trade_permission=False`。

- 震荡市（BTC 大部分时间的状态）→ 所有模型直接失效
- 1h 刚转向但 4h 未跟上 → 冲突 → 不交易
- **此单一条件过滤掉约 60-70% 的市场时间**

#### 问题 2: 只做多，丢掉一半机会

**文件**: `trend_pullback.py:45`, `breakout_confirm.py:40`

- trend_pullback 和 breakout_confirm 仅支持 `long`
- fake_break_reversal 虽支持 short，但依赖 `trade_permission=True`
- **实际效果：下降趋势几乎无信号**

#### 问题 3: 支撑/阻力识别过于原始

**文件**: `structure.py:22-23`

```python
support_center = min(candle.low for candle in ordered[-8:])
resistance_center = max(candle.high for candle in ordered[-8:])
```

- 仅取最近 8 根 K 线极值，不是结构性支撑阻力
- 趋势中支撑不断滑动，入场区间不稳定
- 未考虑成交密集区、历史关键位

#### 问题 4: fake_break_status 默认值逻辑缺陷

**文件**: `structure.py:57,66,71`

```python
# 上升趋势中
fake_break_status = 'fake_breakdown' if fake_breakdown else 'fake_breakout'
```

未发生假突破时，默认标记为对立状态（而非 `'none'`），导致 fake_break_reversal 模型可能误读正常市场结构。

#### 问题 5: 缺少成交量分析

当前系统完全没有成交量指标：

- 突破确认无放量验证
- 假突破判断无缩量配合
- 回踩判断无量能萎缩确认
- 对加密货币市场来说，量价关系是最关键的辅助确认

#### 问题 6: TP 计算基准错误，RR 虚高

**文件**: `trend_pullback.py:69-70`

```python
take_profit_1 = latest_15m.close + (atr_15m * Decimal('3'))  # 从当前价算
```

- TP 从当前 close 计算，但入场区间在支撑位附近
- 当前价可能远高于入场区间，导致 RR 严重虚高
- breakout_confirm 同理（`latest_15m.close + range_height`）

---

## 2. 优化方案

### 2.1 优先级总览

| 优先级 | 编号 | 改动 | 影响文件 | 预期效果 |
|--------|------|------|---------|---------|
| **P0** | O-1 | 环境判断分级许可 | `environment.py` | 信号覆盖率 ×3 |
| **P0** | O-2 | 修复 fake_break_status 默认值 | `structure.py` | 消除误判 |
| **P1** | O-3 | 全面支持做空 | `trend_pullback.py`, `breakout_confirm.py` | 信号数量 ×2 |
| **P1** | O-4 | 加入成交量分析 | `models.py`, `indicators.py`, detectors | 提升准确率 |
| **P1** | O-5 | 修正 TP 计算基准 | `trend_pullback.py`, `breakout_confirm.py` | 真实 RR |
| **P2** | O-6 | 硬门槛改软评分 | 全部 detectors, `scoring.py` | 更多有效信号 |
| **P2** | O-7 | swing point 支撑阻力 | `structure.py` | 提升入场精度 |

---

### 2.2 O-1: 环境判断分级许可（P0）

**目标**: 将二元的 trade_permission 改为分级体系，让更多市场状态可以产生信号。

**当前逻辑**:
```
4h+1h 同向对齐 → trade_permission=True
否则 → trade_permission=False（彻底封死）
```

**改为分级**:

| 级别 | 条件 | trade_permission | alignment_confidence |
|------|------|-----------------|---------------------|
| 强对齐 | 4h + 1h 同向趋势 | True | high |
| 中对齐 | 1h 趋势明确，4h 震荡或弱趋势 | True | medium |
| 弱对齐 | 1h 震荡，但 15m 有明确结构 | True | low |
| 冲突 | 4h 与 1h 明确反向 | False | — |

**关键变更**:

- `alignment_confidence` 作为新字段传递给后续评分
- 在 scoring 中根据 confidence 级别调整得分权重
- 只有 4h 和 1h **明确反向**（一个上一个下）才封死交易

**预期效果**: 信号覆盖率从 ~30% 提升到 ~70%。

---

### 2.3 O-2: 修复 fake_break_status 默认值（P0）

**目标**: 消除 fake_break_reversal 模型的误判来源。

**当前逻辑** (`structure.py:57`):
```python
fake_break_status = 'fake_breakdown' if fake_breakdown else 'fake_breakout'
```

**改为**:
```python
if fake_breakout:
    fake_break_status = 'fake_breakout'
elif fake_breakdown:
    fake_break_status = 'fake_breakdown'
else:
    fake_break_status = 'none'
```

三种趋势状态（上升/下降/震荡）统一使用此逻辑。

---

### 2.4 O-3: 全面支持做空（P1）

**目标**: 在 trend_pullback 和 breakout_confirm 中增加 short 方向。

**trend_pullback short 逻辑**:
- `strategy_bias == 'short'` 时启用
- 检测阻力位回踩（distance_to_resistance）
- 入场区间设在阻力区附近
- 止损在阻力区上方
- TP 向下计算

**breakout_confirm short 逻辑**:
- `breakout_status == 'breakdown_confirmed'` 时启用
- 入场区间设在支撑区下方
- 止损在支撑区上方

---

### 2.5 O-4: 加入成交量分析（P1）

**目标**: 增加量价验证，提升信号准确率。

**新增指标** (`indicators.py`):

| 指标 | 计算方式 | 用途 |
|------|---------|------|
| `volume_sma20` | 最近 20 根 K 线成交量均值 | 基准量 |
| `relative_volume` | 最近一根成交量 / volume_sma20 | 量能强度 |
| `volume_trend` | 最近 5 根量是否递增/递减 | 量能趋势 |

**应用场景**:

- **breakout_confirm**: `relative_volume >= 1.5` 加分，`< 0.8` 减分（假突破风险）
- **fake_break_reversal**: 假突破的那根 K 线 `relative_volume < 1.0` 加分（缩量假突破更可靠）
- **trend_pullback**: 回踩时 `volume_trend == 'decreasing'` 加分（缩量回踩健康）

---

### 2.6 O-5: 修正 TP 计算基准（P1）

**目标**: 消除 RR 虚高，给出真实的盈亏比。

**改动规则**: 所有 TP 从 `entry_mid`（入场区间中点）计算，而非 `latest.close`。

```python
# 修改前
take_profit_1 = latest_15m.close + (atr_15m * Decimal('3'))

# 修改后
entry_mid = (entry_zone_low + entry_zone_high) / Decimal('2')
take_profit_1 = entry_mid + (atr_15m * Decimal('3'))
```

同时将 breakout_confirm 的 TP 也统一为从 entry_mid 出发。

---

### 2.7 O-6: 硬门槛改软评分（P2）

**目标**: 将 detector 中的串联 ValueError 改为扣分制，让更多有效信号进入评分环节。

**设计思路**:

- 保留少量**必须硬门槛**（如 trade_permission=False 且 alignment_confidence 为冲突级别）
- 其余条件改为评分因子：
  - 环境对齐度不高 → 扣 15-25 分（而非直接拒绝）
  - distance_to_support 偏大 → 扣 10-20 分
  - 5m trigger 未确认 → 扣 10 分
- 综合得分低于阈值才拒绝
- 仓位大小与综合得分挂钩

---

### 2.8 O-7: swing point 支撑阻力（P2）

**目标**: 用结构性方法替换简单的 min/max 极值。

**算法**:

1. 检测 swing high / swing low（左右各 N 根 K 线确认）
2. 对 swing points 按价格聚类（ATR 为聚类半径）
3. 按触及次数和时间近远加权排序
4. 取最近的、最强的作为有效支撑/阻力区域

---

## 3. 不变的部分

以下设计保持不变：

- 分层管道架构（indicators → structure → environment → detection → scoring）
- 四时间框架体系（4h / 1h / 15m / 5m）
- 三种交易模型分类（trend_pullback / breakout_confirm / fake_break_reversal）
- 基于规则的评分框架（未来可叠加 LLM 评分）
- 数据持久化和 API 接口

---

## 4. 风险与注意事项

| 风险 | 缓解措施 |
|------|---------|
| 放宽环境判断可能增加假信号 | 通过 alignment_confidence 在评分环节控制质量 |
| 做空逻辑增加代码复杂度 | 对称设计，保持与做多逻辑一致的结构 |
| 成交量数据质量不一 | relative_volume 使用相对值，自适应不同交易所 |
| 无回测验证 | 优化后建议补充回测框架（后续规划） |
