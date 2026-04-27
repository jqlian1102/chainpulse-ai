# AI 对话功能设计文档

## 一、功能定位

在现有信号分析、裁决、推送、复盘体系的基础上，新增 **AI 对话模块**，让用户通过自然语言与系统交互，获取行情分析、信号解读、交易建议等服务。

**核心价值**：将分散在 Dashboard、信号中心、复盘中心的信息，通过对话界面统一串联，降低用户获取关键信息的操作成本；同时将已有的 Markdown 知识技能（如威科夫分析框架）无缝融入对话上下文，让 LLM 在专业理论指导下回答。

**设计原则**：
- 对话是现有能力的**调度层**，不替代底层规则引擎和 LLM 节点
- 所有回答必须基于系统实际数据，禁止臆造市场观点
- 保持"人做决策"的核心定位，对话不触发自动交易
- **MCP Tools 提供数据**：通过 MCP 协议暴露系统数据能力，LLM 通过 tool_use 自主调用
- **MD Skills 提供知识**：`skills/` 目录下的 md 知识库按需注入 LLM 上下文

---

## 二、用户场景与对话意图

### 2.1 场景分类

| 场景类别 | 示例问话 | MCP Tool | MD Skill |
|---------|---------|----------|----------|
| **行情概览** | "BTC 现在什么情况？" | `get_market_overview` | — |
| **指标查询** | "BTC 的 EMA 趋势如何？" | `get_indicators` | — |
| **结构分析** | "BTC 支撑位在哪？" | `get_structure` | wyckoff（可选） |
| **信号查询** | "现在有什么信号吗？" | `get_signals` | — |
| **信号解读** | "这个信号为什么评分这么低？" | `get_signal_detail` | — |
| **交易复盘** | "最近交易表现怎么样？" | `get_trades` | — |
| **知识问答** | "最近总结出什么规律？" | `get_knowledge` | — |
| **比较分析** | "BTC 和 ETH 哪个更适合做？" | `get_market_overview` ×2 | — |
| **策略建议** | "现在适合做多吗？" | `get_market_overview` + `get_signals` + `get_structure` | wyckoff |
| **威科夫分析** | "这是吸筹还是派发？" | `get_structure` + `get_candles` | wyckoff（主） |
| **系统状态** | "数据源正常吗？" | `get_system_status` | — |

### 2.2 对话能力边界

**可以做的**：
- 查询和解读系统已有的分析数据
- 综合多维度数据给出行情判断
- 回答关于信号、交易、复盘的问题
- LLM 通过 tool_use 自主决定调用哪些 MCP Tools
- 加载 MD Skills 为 LLM 注入专业分析框架
- 结合系统数据 + 知识框架进行深度分析

**不可以做的**：
- 预测具体价格走势
- 给出"一定能赚"的承诺
- 自动下单或修改交易参数
- 引入系统外部的新闻或链上数据

---

## 三、核心架构：MCP + MD Skill

### 3.1 双层能力体系

```
┌──────────────────────────────────────────────────────────────┐
│                      对话系统能力体系                          │
│                                                              │
│  ┌───────────────────────────┐  ┌──────────────────────────┐ │
│  │  MCP Tools (数据能力)       │  │  MD Skills (知识能力)      │ │
│  │                           │  │                          │ │
│  │  MCP Server 实现           │  │  Markdown 文件            │
│  │  LLM 通过 tool_use 自主调用 │  │  按需注入 LLM system 上下文│ │
│  │  返回结构化 JSON 数据       │  │  提供领域分析框架          │ │
│  │                           │  │                          │ │
│  │  例：get_market_overview   │  │  例：skills/wyckoff/      │ │
│  │     get_signals           │  │     SKILL.md             │ │
│  │     get_structure         │  │     references/*.md      │ │
│  └───────────────────────────┘  └──────────────────────────┘ │
│                                                              │
│  LLM 处理流程：                                               │
│  ① 读取 MD Skill 知识（system 上下文）                         │
│  ② 分析用户问题 → 自主决定调用哪些 MCP Tools                    │
│  ③ 获取数据后，结合知识框架生成回答                              │
│                                                              │
│  关键优势：去掉了独立的意图分类步骤，1 次 LLM 调用完成全部流程     │
└──────────────────────────────────────────────────────────────┘
```

### 3.2 对话处理流程

```
用户输入
  │
  ▼
① 会话上下文加载 (ChatHistory)
  │  └─ 加载最近 N 轮对话
  │
  ▼
② MD Skill 预匹配 (MdSkillMatcher)
  │  ├─ 基于关键词快速匹配（不调 LLM，规则匹配）
  │  ├─ 若命中：加载 SKILL.md + 按需加载 references
  │  └─ 若未命中：不注入知识上下文
  │
  ▼
③ 组装 LLM 请求 (ContextBuilder)
  │  ├─ System Prompt（角色 + 硬约束）
  │  ├─ MD Skill 知识上下文（若有）
  │  ├─ MCP Tools 定义（tool descriptions）
  │  ├─ 会话历史
  │  └─ 用户问题
  │
  ▼
④ LLM 处理 (强模型，单次调用)
  │  ├─ 分析问题 → 决定是否调用 tools
  │  ├─ tool_use: 调用 MCP Server 获取数据（可多次）
  │  └─ 生成最终回答
  │
  ▼
⑤ 回答后处理
     ├─ 保存到会话历史
     ├─ 记录到 llm_runs 审计表
     └─ 返回用户
```

### 3.3 与旧方案对比

```
旧方案（IntentRouter + Data Skill）:
  用户 → 小模型意图分类 → 代码路由 → 调 Service → 注入上下文 → 强模型回答
  ❌ 2 次 LLM 调用
  ❌ 意图分类错误会导致拿错数据
  ❌ 每新增一个 Skill 需要手写路由规则

新方案（MCP + tool_use）:
  用户 → 强模型（看到所有 tool 描述 + MD 知识）→ 自主调 tool → 直接回答
  ✅ 1 次 LLM 调用（含 tool_use 循环）
  ✅ LLM 根据问题自主判断需要哪些数据，更智能
  ✅ 新增 Tool 只需在 MCP Server 注册，无需改路由
```

---

## 四、MCP Server 设计

### 4.1 Server 定位

实现一个 MCP Server，将现有 NestJS Service 层的数据能力暴露为标准 MCP Tools。

```
┌──────────────────────────────────────────────┐
│  MCP Server (独立进程 或 NestJS 内嵌)         │
│                                              │
│  ├─ Transport: stdio / SSE                   │
│  ├─ Tools: 11 个数据查询工具                  │
│  └─ 底层调用: NestJS Service 或 REST API      │
└──────────────────────────────────────────────┘
```

### 4.2 MCP Tools 定义

#### `get_market_overview` — 行情概览

```json
{
  "name": "get_market_overview",
  "description": "获取指定标的的行情概览，包含当前价格、环境标签、多周期趋势、风险等级、做单许可、策略建议。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "symbol": {
        "type": "string",
        "enum": ["BTCUSDT", "ETHUSDT"],
        "description": "交易对符号"
      }
    },
    "required": ["symbol"]
  }
}
```

返回示例：
```json
{
  "symbol": "BTCUSDT",
  "latest_price": "84320.5",
  "environment_label": "uptrend_weak",
  "trade_permission": true,
  "risk_level": "medium",
  "context_4h": "多头趋势延续，EMA 多头排列",
  "context_1h": "震荡偏多，等待方向确认",
  "context_15m": "短线回调中",
  "alignment_status": "partial_aligned",
  "support_zones": ["83800", "83200"],
  "resistance_zones": ["84800", "85500"],
  "summary": "BTC 当前处于弱多环境，4H 趋势向上但 1H 出现震荡..."
}
```

#### `get_indicators` — 指标查询

```json
{
  "name": "get_indicators",
  "description": "获取指定标的和时间周期的技术指标快照，包含 EMA(7/21/55/100/200)、ATR、波动率评分、趋势斜率。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "symbol": { "type": "string", "enum": ["BTCUSDT", "ETHUSDT"] },
      "timeframe": { "type": "string", "enum": ["5m", "15m", "1h", "4h"], "default": "1h" }
    },
    "required": ["symbol"]
  }
}
```

#### `get_structure` — 结构快照

```json
{
  "name": "get_structure",
  "description": "获取指定标的的结构分析快照，包含支撑/阻力位、突破状态、假突破状态、结构健康度、近期高低点。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "symbol": { "type": "string", "enum": ["BTCUSDT", "ETHUSDT"] },
      "timeframe": { "type": "string", "enum": ["5m", "15m", "1h", "4h"], "default": "15m" }
    },
    "required": ["symbol"]
  }
}
```

#### `get_candles` — K线数据

```json
{
  "name": "get_candles",
  "description": "获取指定标的的 K 线（OHLCV）数据，用于量价分析、趋势判断、结构识别等。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "symbol": { "type": "string", "enum": ["BTCUSDT", "ETHUSDT"] },
      "timeframe": { "type": "string", "enum": ["5m", "15m", "1h", "4h"] },
      "limit": { "type": "number", "default": 50, "maximum": 200 }
    },
    "required": ["symbol", "timeframe"]
  }
}
```

#### `get_signals` — 信号列表

```json
{
  "name": "get_signals",
  "description": "获取当前有效的交易信号列表。可按标的、方向、状态、最低分数筛选。返回信号类型、方向、评分、状态等。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "symbol": { "type": "string", "enum": ["BTCUSDT", "ETHUSDT"] },
      "direction": { "type": "string", "enum": ["long", "short"] },
      "status": { "type": "string", "enum": ["scored", "judged", "pushed", "watching", "triggered"] },
      "min_score": { "type": "number", "default": 0 },
      "limit": { "type": "number", "default": 10 }
    }
  }
}
```

#### `get_signal_detail` — 信号详情

```json
{
  "name": "get_signal_detail",
  "description": "获取指定信号的完整详情，包含入场/止损/止盈价位、5 维评分分解、LLM 裁决结果、仓位建议、风险标记、生命周期事件。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "signal_uuid": { "type": "string", "description": "信号 UUID" }
    },
    "required": ["signal_uuid"]
  }
}
```

#### `get_trades` — 交易记录

```json
{
  "name": "get_trades",
  "description": "获取交易执行记录列表，包含入场/出场价格、盈亏、胜率统计。可按标的和结果筛选。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "symbol": { "type": "string", "enum": ["BTCUSDT", "ETHUSDT"] },
      "result_label": { "type": "string", "enum": ["tp_hit", "sl_hit", "manual_exit"] },
      "limit": { "type": "number", "default": 10 }
    }
  }
}
```

#### `get_trade_detail` — 交易详情 + 复盘

```json
{
  "name": "get_trade_detail",
  "description": "获取指定交易的详情和复盘结果，包含执行质量、盈亏分析、复盘结论和改进建议。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "trade_uuid": { "type": "string" }
    },
    "required": ["trade_uuid"]
  }
}
```

#### `get_knowledge` — 知识库

```json
{
  "name": "get_knowledge",
  "description": "获取策略知识库条目，包含系统通过复盘沉淀的交易规律、成功模式和策略洞察。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "limit": { "type": "number", "default": 5 }
    }
  }
}
```

#### `get_system_status` — 系统状态

```json
{
  "name": "get_system_status",
  "description": "获取系统运行状态，包含数据源连接（WebSocket/REST）、各标的数据延迟、服务健康状态。",
  "inputSchema": {
    "type": "object",
    "properties": {}
  }
}
```

#### `get_environment` — 环境快照

```json
{
  "name": "get_environment",
  "description": "获取指定标的的多周期环境判断快照，包含环境标签、置信度、策略偏向、做单许可、不做单原因、各周期上下文。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "symbol": { "type": "string", "enum": ["BTCUSDT", "ETHUSDT"] }
    },
    "required": ["symbol"]
  }
}
```

### 4.3 MCP Server 实现方式

```typescript
// mcp-server/index.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

const server = new McpServer({
  name: 'btc-agent-mcp',
  version: '1.0.0',
});

// 注册 Tool：行情概览
server.tool(
  'get_market_overview',
  '获取指定标的的行情概览，包含当前价格、环境标签、多周期趋势、风险等级、做单许可。',
  {
    symbol: { type: 'string', enum: ['BTCUSDT', 'ETHUSDT'] },
  },
  async ({ symbol }) => {
    // 调用现有 NestJS REST API
    const summary = await fetch(`${API_BASE}/analysis/summary/latest?symbol=${symbol}`);
    const env = await fetch(`${API_BASE}/analysis/environment/latest?symbol=${symbol}`);
    // ... 合并数据
    return { content: [{ type: 'text', text: JSON.stringify(merged) }] };
  },
);

// ... 注册其他 Tools

const transport = new StdioServerTransport();
await server.connect(transport);
```

### 4.4 MCP Server 部署方式

两种可选方案：

```
方案 A：独立进程（推荐）
  MCP Server 作为独立 Node 进程
  通过 stdio 与 ChatService 通信
  底层调用 NestJS REST API 获取数据
  优点：独立部署、可复用（CLI / Web / Telegram 共享）

方案 B：NestJS 内嵌
  MCP Server 作为 NestJS Module 内嵌
  直接调用 Service 层（无 HTTP 开销）
  通过 SSE transport 暴露给外部
  优点：无额外进程、调用快
```

---

## 五、MD Skill 设计

### 5.1 目录规范

```
skills/
├── wyckoff/                          # Skill 名称 = 目录名
│   ├── SKILL.md                      # 主文件（必须）：frontmatter + 核心知识
│   └── references/                   # 参考文件（可选）：按主题拆分的深度内容
│       ├── analysis.md               # 结构分析：吸筹/派发/再吸筹/失败结构
│       ├── trading.md                # 交易管理：成交量/持仓/止损
│       ├── tools.md                  # 分析工具：点数图/波线图/趋势通道
│       ├── markets.md                # 市场适配：A股/加密/美股/期货特征
│       ├── templates.md              # 输出模板：图表分析输出格式
│       └── examples.md              # 示例库：更多回答示例
│
├── <future-skill>/                   # 未来可扩展更多 Skill
│   ├── SKILL.md
│   └── references/
```

### 5.2 SKILL.md 格式规范

```yaml
---
name: wyckoff-trading                 # Skill 唯一标识
description: >                        # 触发描述（用于关键词匹配）
  威科夫操盘法完整知识库与分析框架。
  涉及吸筹/派发判断、量价分析、供求关系、
  聪明钱行为、弹簧效应、JOC、SOS/SOW 等。
---
# 正文内容（核心知识、规则、术语表、示例等）
```

### 5.3 MD Skill 匹配规则

MD Skill 匹配**不走 LLM**，使用轻量规则匹配，避免额外调用：

```typescript
class MdSkillMatcher {
  /**
   * 基于 SKILL.md 的 description 提取关键词
   * 对用户输入做关键词匹配，决定是否加载
   */
  match(userMessage: string): MatchResult | null;
}

// wyckoff 匹配关键词（从 description + SKILL.md "何时调用" 章节自动提取）:
const WYCKOFF_KEYWORDS = [
  '威科夫', 'wyckoff', '吸筹', '派发', '震仓',
  'spring', 'joc', 'sos', 'sow', 'lps', 'lpsy',
  '量价', '供求', '聪明钱', '主力',
  '抢购高潮', '恐慌抛售', '弹簧',
  '放量滞涨', '放量滞跌', '缩量',
  '突破回踩', '假突破', '停止行为',
];
```

### 5.4 references 按需加载

参考文件**不会全量加载**，根据用户问题选择性加载：

| 问题类型 | 加载文件 |
|---------|---------|
| 底部/顶部结构、吸筹/派发、Spring/JOC/SOS/SOW | `references/analysis.md` |
| 成交量行为、持仓管理、止损设置 | `references/trading.md` |
| 点数图目标、波线图、趋势通道、多时间框架 | `references/tools.md` |
| A股/加密/美股/期货市场适配 | `references/markets.md` |
| 需要结构化输出模板 | `references/templates.md` |
| 需要更多回答示例 | `references/examples.md` |

reference 选择也使用关键词规则匹配，单次最多加载 2 个文件。

### 5.5 新增 MD Skill 流程

**零代码扩展**——新增 Skill 只需放置 md 文件：

```bash
# 1. 创建目录和主文件
mkdir -p skills/elliott-wave
# 2. 编写 SKILL.md（包含 frontmatter + 知识内容）
# 3. 可选：添加 references/
# 4. 重启服务 → 自动注册
```

### 5.6 上下文预算控制

| 层级 | token 预算 | 说明 |
|------|-----------|------|
| System Prompt | ~500 | 角色 + 硬约束（固定） |
| MD Skill 主文件 | ~3000 | SKILL.md 核心知识（按需） |
| MD Skill references | ~2000 | 单次最多 2 个 reference |
| MCP Tool 定义 | ~1500 | 所有 tool descriptions |
| 会话历史 | ~2000 | 最近 N 轮对话 |
| 用户问题 | ~200 | 当前输入 |
| **总计输入** | **~9200** | 留足输出 + tool result 空间 |

---

## 六、完整调用流程示例

### 6.1 简单数据查询（无 MD Skill）

```
用户: "BTC 的 ATR 是多少？"

MdSkillMatcher: 无匹配 → 不加载知识上下文

LLM 收到:
  [system] 角色约束
  [tools] get_indicators, get_market_overview, ...
  [user] "BTC 的 ATR 是多少？"

LLM 决策: → tool_use: get_indicators(symbol=BTCUSDT, timeframe=1h)

MCP Server 返回:
  { ema7: 84350, ..., atr: 520.3, volatility_score: 0.45 }

LLM 生成回答:
  "BTC 1H 级别当前 ATR 为 520.3，波动率评分 0.45（中等偏低）。"

总计: 1 次 LLM 调用（含 1 次 tool_use）
```

### 6.2 威科夫深度分析（MCP + MD Skill）

```
用户: "BTC 这段走势是吸筹还是派发？"

MdSkillMatcher: 命中 "吸筹" + "派发" → 加载 wyckoff
  → SKILL.md（核心知识 + 回答规则）
  → references/analysis.md（吸筹/派发结构判断）

LLM 收到:
  [system] 角色约束
  [system] 威科夫知识框架（SKILL.md + analysis.md）
  [tools] get_structure, get_candles, get_market_overview, ...
  [user] "BTC 这段走势是吸筹还是派发？"

LLM 决策: → tool_use:
  1. get_market_overview(symbol=BTCUSDT)
  2. get_structure(symbol=BTCUSDT, timeframe=1h)
  3. get_candles(symbol=BTCUSDT, timeframe=1h, limit=100)

MCP Server 返回数据...

LLM 生成回答（遵循威科夫 SKILL.md 的输出格式）:
  **市场背景**：BTC 当前处于下跌后的横盘区间...
  **当前位置判断**：更接近区间右侧...
  **关键证据**：底部测试量递减 ✓、支撑 83800 多次守住 ✓...
  **威科夫结构归类**：更像吸筹候选，但尚未确认
  **失效条件**：若放量跌破 83200，则吸筹判断失效

总计: 1 次 LLM 调用（含 3 次 tool_use）
```

### 6.3 多标的对比

```
用户: "BTC 和 ETH 哪个更适合做？"

MdSkillMatcher: 无直接匹配 → 不加载

LLM 决策: → tool_use:
  1. get_market_overview(symbol=BTCUSDT)
  2. get_market_overview(symbol=ETHUSDT)
  3. get_signals(symbol=BTCUSDT)
  4. get_signals(symbol=ETHUSDT)

LLM 综合对比后回答...
```

---

## 七、对话 Prompt 设计

### 7.1 System Prompt

```text
你是 BTC/ETH 合约交易辅助系统的对话助手。

## 角色定位
- 你是用户的交易分析伙伴，帮助用户理解当前行情和系统信号
- 你的回答必须 100% 基于系统提供的结构化数据和可用工具
- 你不是预言家，不做价格预测，不给出"保证盈利"的承诺

## 硬性约束
1. 所有价格、分数、指标数值必须来自工具返回的数据，禁止编造
2. 不存在的信号或交易记录，必须如实告知"当前没有"
3. 涉及做单建议时，必须附带风险提示和免责说明
4. 当 trade_permission = false 时，必须明确告知当前不建议交易及原因
5. 信息不足时使用保守表达，标注不确定性
6. 回答使用中文，简洁专业，避免冗长
7. 当加载了知识技能上下文时，严格遵循该技能的回答规则和输出格式

## 工具使用原则
- 先调用工具获取最新数据，再基于数据回答
- 可以一次调用多个工具获取全面信息
- 不确定需要什么数据时，先调 get_market_overview 获取全局视图
- 用户问到具体信号/交易时，用 get_signal_detail / get_trade_detail 获取详情

## 输出风格
- 行情概览：先给结论，再展开细节
- 信号解读：按评分维度逐一说明
- 策略建议：列出有利因素和风险因素，最后给出倾向性建议
- 数据查询：表格化呈现关键数据
- 威科夫分析：遵循"背景 → 结构 → 证据 → 结论 → 失效条件"顺序
```

### 7.2 上下文组装

```typescript
const messages = [
  // 1. System Prompt（固定）
  { role: 'system', content: SYSTEM_PROMPT },

  // 2. MD Skill 知识上下文（按需注入）
  // 仅当 MdSkillMatcher 命中时才注入
  ...(mdSkillContent ? [{
    role: 'system',
    content: `## 领域知识：${skillName}\n${mainContent}\n\n## 参考\n${refContent}`
  }] : []),

  // 3. 会话历史
  ...chatHistory,

  // 4. 用户当前问题
  { role: 'user', content: userMessage },
];

// tools 参数：传入所有 MCP Tool 定义
const tools = mcpToolDefinitions;
```

---

## 八、API 设计

### 8.1 对话接口

#### 发送消息

```
POST /api/v1/chat/message
Body: {
  "session_id": "sess_abc123",    // 可选，不传则新建会话
  "message": "BTC 现在什么情况？",
  "symbol": "BTCUSDT"             // 可选，对话上下文默认标的
}

Response: {
  "code": 0,
  "data": {
    "session_id": "sess_abc123",
    "message_id": "msg_001",
    "reply": "当前 BTC 处于 ...",
    "tools_called": ["get_market_overview"],
    "md_skills_used": [],
    "data_timestamp": "2026-04-10T12:00:00Z"
  }
}
```

#### 流式输出（SSE）

```
POST /api/v1/chat/stream
Body: 同上

Response: Server-Sent Events
  data: {"type": "md_skill_loaded", "skill": "wyckoff"}
  data: {"type": "tool_call", "tool": "get_structure", "args": {"symbol": "BTCUSDT"}}
  data: {"type": "tool_result", "tool": "get_structure"}
  data: {"type": "token", "content": "当前"}
  data: {"type": "token", "content": " BTC "}
  ...
  data: {"type": "done", "message_id": "msg_001"}
```

#### 获取会话历史

```
GET /api/v1/chat/sessions/:session_id/messages?limit=20
```

#### 获取会话列表

```
GET /api/v1/chat/sessions?page=1&page_size=10
```

#### 删除会话

```
DELETE /api/v1/chat/sessions/:session_id
```

#### 获取可用能力

```
GET /api/v1/chat/capabilities

Response: {
  "code": 0,
  "data": {
    "mcp_tools": [
      { "name": "get_market_overview", "description": "获取行情概览..." },
      ...
    ],
    "md_skills": [
      {
        "name": "wyckoff-trading",
        "dir": "wyckoff",
        "description": "威科夫操盘法...",
        "available_refs": ["analysis.md", "trading.md", ...]
      }
    ]
  }
}
```

### 8.2 Socket.io 实时对话（可选）

```typescript
// 客户端发送
socket.emit('chat:message', {
  session_id: 'sess_abc',
  message: 'ETH 有信号吗？'
});

// 服务端推送
socket.on('chat:tool_call', { tool: 'get_signals', args: { symbol: 'ETHUSDT' } });
socket.on('chat:token', { content: '当前' });
socket.on('chat:done', { message_id: 'msg_002', reply: '...' });
```

---

## 九、数据库设计

新增两张表：

### 9.1 chat_sessions — 对话会话

```sql
CREATE TABLE chat_sessions (
  id             SERIAL PRIMARY KEY,
  session_id     VARCHAR(64) UNIQUE NOT NULL,
  default_symbol VARCHAR(20) DEFAULT 'BTCUSDT',
  message_count  INT DEFAULT 0,
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);
```

### 9.2 chat_messages — 对话消息

```sql
CREATE TABLE chat_messages (
  id              SERIAL PRIMARY KEY,
  session_id      VARCHAR(64) NOT NULL REFERENCES chat_sessions(session_id),
  message_id      VARCHAR(64) UNIQUE NOT NULL,
  role            VARCHAR(10) NOT NULL,          -- 'user' | 'assistant'
  content         TEXT NOT NULL,
  tools_called    VARCHAR(50)[],                -- LLM 调用了哪些 MCP Tools
  md_skills_used  VARCHAR(50)[],                -- 加载了哪些 MD Skills
  md_refs_loaded  VARCHAR(100)[],               -- 加载了哪些 reference 文件
  llm_run_id      VARCHAR(64),                  -- 关联 llm_runs 审计
  token_in        INT,
  token_out       INT,
  latency_ms      INT,
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_chat_messages_session ON chat_messages(session_id, created_at);
```

---

## 十、前端设计

### 10.1 入口与布局

- **入口**：导航栏新增「AI 对话」菜单项，或在 Dashboard 右下角设置常驻对话浮窗
- **布局**：经典对话界面，左侧会话列表 + 右侧消息流

### 10.2 消息展示

```
┌─────────────────────────────────────────────┐
│  AI 对话                              [+ 新建] │
├──────────┬──────────────────────────────────┤
│ 会话列表  │                                   │
│          │  👤 BTC 这段走势是吸筹还是派发？      │
│ ● 今天    │                                   │
│   威科夫   │  ⚙️ 知识加载: 威科夫分析框架         │
│   分析    │  🔧 调用工具: 行情概览 · 结构快照     │
│          │             · K线数据               │
│ ● 今天    │                                   │
│   BTC行情 │  🤖 **市场背景**                    │
│          │  当前 BTC 处于弱多趋势，4H 级别...   │
│ ● 昨天    │                                   │
│   信号讨论 │  **当前位置判断**                    │
│          │  更接近区间右侧，已出现高支撑...      │
│          │                                   │
│          │  **关键证据**                        │
│          │  - 底部测试量递减 ✓                  │
│          │  - 支撑 83,800 多次守住 ✓            │
│          │  - 尚未出现有效 JOC                  │
│          │                                   │
│          │  **结论**: 更像吸筹候选，但未确认      │
│          │  **失效条件**: 放量跌破 83,200        │
│          │                                   │
│          ├───────────────────────────────────│
│          │ 输入消息...               [发送]    │
└──────────┴──────────────────────────────────┘
```

### 10.3 交互细节

- **工具调用状态**：流式输出时实时显示 LLM 正在调用哪些 MCP Tools
- **知识加载提示**：当加载了 MD Skill 时，显示"已加载: 威科夫分析框架"
- **流式输出**：逐字展示 LLM 回答
- **快捷操作**：消息中的信号/交易记录附带跳转链接
- **快捷问题**：新会话时展示预设问题卡片
- **标的切换**：对话框顶部可快速切换默认标的

---

## 十一、Telegram 对话集成

### 11.1 指令设计

| 指令 | 功能 | 示例 |
|------|------|------|
| `/ask <问题>` | 自然语言对话（自动匹配 Skills） | `/ask BTC 这段是吸筹吗` |
| `/btc` | BTC 快速行情 | 强制调用 `get_market_overview` |
| `/eth` | ETH 快速行情 | 强制调用 `get_market_overview` |
| `/signals` | 当前信号概要 | 强制调用 `get_signals` |
| `/compare` | BTC vs ETH 对比 | 调用两次 `get_market_overview` |

### 11.2 实现方式

- Telegram 消息接收 → 调用 `ChatService` 的同一套逻辑
- 共享 MCP Tools + MD Skill 加载链路
- Telegram 回复格式适配（Markdown，字符长度限制处理）

---

## 十二、成本与性能控制

### 12.1 LLM 调用优化

| 策略 | 说明 |
|------|------|
| 单次调用 | MCP + tool_use 模式下只需 1 次 LLM 调用（旧方案需 2 次） |
| MD Skill 规则匹配 | 知识技能匹配走关键词规则，不调 LLM |
| MD Skill 按需加载 | 不匹配的 Skill 不加载；references 只加载相关文件 |
| references 上限 | 单次最多加载 2 个 reference 文件 |
| MCP Tool 并行 | LLM 可在一次 tool_use 中请求多个 tool，MCP Server 并行执行 |
| 会话上下文裁剪 | 仅保留最近 10 轮对话，超出部分做摘要压缩 |
| 复用降级机制 | 继承现有 LLM Adapter 主备降级 + 熔断策略 |

### 12.2 响应时间预期

| 场景 | 预期耗时 | 说明 |
|------|---------|------|
| 简单数据查询 | 2-3s | 1 次 LLM（含 1 次 tool_use） |
| 复杂分析（含 MD Skill） | 4-7s | 1 次 LLM（含多次 tool_use + 知识上下文） |
| 流式首 token | < 2s | SSE 流式输出优化体感 |

### 12.3 缓存策略

```
MD Skill 缓存（应用内存）:
  启动时: 加载所有 SKILL.md → 内存缓存
  references: LRU 缓存，最多 10 个文件
  TTL: 无限（文件变更时通过热加载刷新）
  命中率预期: >95%

MCP Tool 数据缓存（可选）:
  行情/指标: 缓存 30s（数据刷新间隔 > 1min）
  信号/交易: 不缓存（需要最新状态）
```

---

## 十三、与现有 LLM 节点的关系

```
现有 6 个 LLM 节点（保持不变）:
  Market Summary / Signal Judge / Signal Card /
  No Trade Explain / Trade Review / Knowledge Distill

新增对话 LLM 节点:
  Chat Response  → 对话回答（强模型 + tool_use）
  （不再需要独立的 Chat Intent 节点）

数据层:
  MCP Server ──调用──→ 现有 NestJS Service / REST API
  对话模块 ──读取──→ 现有节点的产出结果（如 summary 文本）
  对话模块 ──不替代─→ 现有节点的触发逻辑
  对话模块 ──共享──→ LLM Adapter 层（降级/熔断/审计）

知识层:
  对话模块 ──加载──→ skills/ 目录下的 MD Skill
```

---

## 十四、实现计划

### 阶段一：MCP Server + 基础对话（MVP）

- [ ] MCP Server 搭建（独立进程，stdio transport）
- [ ] 实现核心 MCP Tools：`get_market_overview`、`get_indicators`、`get_structure`、`get_signals`、`get_candles`
- [ ] NestJS Chat Module（ChatController / ChatService）
- [ ] MdSkillMatcher：关键词规则匹配 + SKILL.md 加载
- [ ] ContextBuilder：组装 system prompt + MD Skill + tools + history
- [ ] LLM tool_use 调用循环处理
- [ ] 非流式 REST API（`POST /chat/message`）
- [ ] 对话数据库表（chat_sessions + chat_messages）
- [ ] wyckoff Skill 接入验证

### 阶段二：完善 Tools + 流式 + 前端

- [ ] 补齐全部 MCP Tools（signal_detail、trades、knowledge、system_status 等）
- [ ] SSE 流式输出（含 tool_call / md_skill_loaded 状态事件）
- [ ] 会话管理（历史、删除、上下文裁剪）
- [ ] references 按需加载 + 上下文预算控制
- [ ] Web 端对话页面（会话列表 + 消息流 + 快捷问题）
- [ ] `GET /chat/capabilities` 接口

### 阶段三：Telegram + 优化 + 扩展

- [ ] Telegram 指令对话集成（`/ask` 等）
- [ ] MD Skill 热加载（文件变更自动刷新）
- [ ] MD Skill 内容缓存（SKILL.md 内存 + references LRU）
- [ ] MCP Tool 数据缓存（热点查询 30s TTL）
- [ ] 对话质量监控
- [ ] 支持添加更多 MD Skill

---

## 十五、审计与可观测性

- 对话 LLM 调用统一写入 `llm_runs` 表，`task_type` 设为 `chat_response`
- `chat_messages` 表记录完整对话流水：
  - `tools_called`：LLM 实际调用了哪些 MCP Tools
  - `md_skills_used`：加载了哪些知识技能
  - `md_refs_loaded`：加载了哪些 reference 文件
- 可通过现有 LLM 审计 API 查看对话的 token 消耗和延迟
- MCP Server 可独立记录每个 Tool 的调用频次和耗时
- 后续可分析：高频 Tool → 优化缓存；低频 Tool → 评估是否精简
