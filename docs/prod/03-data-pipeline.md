# 数据采集与调度设计

## 1. 币安 WebSocket 接入方案

### 1.1 订阅通道

使用币安合约 WebSocket（fstream），订阅 BTC/ETH 的 4 个周期 K 线：

```
wss://fstream.binance.com/stream?streams=
  btcusdt@kline_5m/
  btcusdt@kline_15m/
  btcusdt@kline_1h/
  btcusdt@kline_4h/
  ethusdt@kline_5m/
  ethusdt@kline_15m/
  ethusdt@kline_1h/
  ethusdt@kline_4h
```

共 8 个 stream，一个连接即可。

### 1.2 数据处理流程

```
币安 WS → NestJS WS Client → K线收盘判断 → 写入 PostgreSQL
                                    │
                                    ├─ 收盘 K 线 (x=true) → 触发分析流水线
                                    └─ 未收盘 K 线 (x=false) → 更新 Redis 实时缓存
```

### 1.3 K 线收盘判断

币安 WS 推送的 kline 事件中包含 `x` 字段：
- `x = true`：该 K 线已收盘（closed），应写入数据库并触发分析
- `x = false`：该 K 线未收盘，仅更新 Redis 实时缓存供前端展示

### 1.4 WS 数据格式

```json
{
  "e": "kline",
  "s": "BTCUSDT",
  "k": {
    "t": 1712534400000,
    "T": 1712534699999,
    "s": "BTCUSDT",
    "i": "5m",
    "o": "84210.50",
    "h": "84320.00",
    "l": "84180.00",
    "c": "84295.50",
    "v": "1823.23",
    "x": true
  }
}
```

---

## 2. 历史数据补全

### 2.1 启动时补全

系统启动时，通过币安 REST API 拉取最近历史 K 线补全数据库：

```
GET https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=5m&limit=500
```

每个 symbol + timeframe 组合拉取 500 根（共 8 次请求）。

### 2.2 补全逻辑

1. 查询数据库中该 symbol+timeframe 最新一条记录的 candle_time
2. 拉取从该时间到当前的所有 K 线
3. 批量 upsert 写入（ON CONFLICT DO NOTHING）
4. 若数据库为空，拉取最近 500 根

### 2.3 补全状态

```
启动 → 补全中(syncing) → 补全完成(ready) → 开始接收 WS 数据
```

补全未完成时不触发分析流水线。

---

## 3. 连接管理

### 3.1 心跳
- 币安要求每 3 分钟内发送一次 pong 响应
- 或主动发送 ping frame

### 3.2 断线重连
- 指数退避重连：1s → 2s → 4s → 8s → 16s → 30s（上限）
- 重连后自动重新订阅 + 补全断线期间遗漏的 K 线

### 3.3 监控指标
- `ws_connected`：连接状态（0/1）
- `ws_last_data_time`：最后一次收到数据的时间
- `ws_reconnect_count`：重连次数
- 超过 1 分钟无数据 → 记录告警日志

### 3.4 降级方案
币安 WS 持续不可用时，降级为 REST 轮询模式：
- 每 1 分钟调用 REST API 拉取最新 K 线
- 性能下降但保证系统不停摆

---

## 4. 分析调度设计

### 4.1 触发时机

分析由 **K 线收盘事件驱动**，而非定时轮询：

| 触发事件 | 执行内容 | 频率 |
|---------|---------|------|
| 5m K 线收盘 | 更新 5m 指标+结构 → 检查触发条件 → 更新活跃信号状态 | ~288次/天 |
| 15m K 线收盘 | 更新 15m 指标+结构 → 候选信号识别+评分 | ~96次/天 |
| 1H K 线收盘 | 更新 1H 指标+结构+环境 → 生成市场摘要 | 24次/天 |
| 4H K 线收盘 | 更新 4H 指标+结构+环境 → 生成背景判断 | 6次/天 |

### 4.2 分析流水线

每次 K 线收盘触发的分析按以下顺序串行执行：

```
Step 1: 指标计算（Python）
    ↓
Step 2: 结构识别（Python）
    ↓
Step 3: 环境判断（Python，聚合多周期）
    ↓
Step 4: 候选信号识别（Python，3 模型并行检查）
    ↓
Step 5: 规则评分（Python）
    ↓
Step 6: [若 rule_score >= 65] LLM 二次裁决（NestJS → LLM API）
    ↓
Step 7: [若通过裁决] 交易卡片生成（NestJS → LLM API）
    ↓
Step 8: 推送 Telegram + 更新 Web（NestJS）
```

### 4.3 5m 轻量分析 vs 15m+ 完整分析

- **5m 收盘**：仅更新 5m 级别指标和结构，检查已有活跃信号的触发/失效条件，不做完整候选信号识别
- **15m/1H/4H 收盘**：触发完整分析流水线，包括候选信号识别和评分

### 4.4 BTC 与 ETH 并行

同一时刻 BTC 和 ETH 的 K 线可能同时收盘，二者的分析**可并行执行**（互不依赖）。

---

## 5. 事件触发型推送

除了 K 线收盘驱动的分析外，以下场景触发事件推送：

| 事件 | 触发条件 | 推送内容 | 渠道 |
|------|---------|---------|------|
| 信号状态变化 | signal_status 转换 | 状态更新通知 | Web（WS） |
| 逻辑失效 | 入场后触达失效条件 | 失效提醒 | Telegram + Web |
| 止盈触达 | 价格到达 TP1/TP2 | 止盈提醒 | Telegram + Web |
| 止损触达 | 价格到达 SL | 止损提醒 | Telegram + Web |
| 环境切换 | environment_label 变化 | 环境变化通知 | Telegram + Web |

---

## 6. 不做单推送频控

### 6.1 问题
大部分时间分析结果是"不做单"，如果每次都推送 Telegram，用户会被淹没。

### 6.2 规则
- 不做单说明 **默认不推送 Telegram**，仅在 Web 展示
- 仅以下情况推送一次不做单提醒：
  1. 环境标签从可交易状态变为 `no_trade_zone` 或 `conflict_zone`
  2. 活跃信号从 `watching` 变为 `invalidated`
- 同一 symbol + 同一原因，**2 小时内不重复推送**

---

## 7. Redis 缓存设计

| Key 格式 | 内容 | TTL |
|----------|------|-----|
| `rt:kline:{symbol}:{tf}` | 当前未收盘 K 线实时数据 | 与周期等长 |
| `cache:indicator:{symbol}:{tf}` | 最新指标快照 | 下次收盘自动覆盖 |
| `cache:environment:{symbol}` | 最新环境快照 | 下次收盘自动覆盖 |
| `cache:summary:{symbol}` | 最新市场摘要 | 下次生成自动覆盖 |
| `lock:analysis:{symbol}:{tf}` | 分析流水线锁（防重复执行） | 60s |
| `alert:dedup:{symbol}:{reason}` | 推送去重标记 | 7200s（2小时） |
