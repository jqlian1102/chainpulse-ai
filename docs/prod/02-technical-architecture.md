# 技术架构与选型

## 1. 技术栈总览

| 层级 | 技术选型 | 说明 |
|------|---------|------|
| 分析引擎 | Python 3.13+ (FastAPI) | 技术指标计算、规则引擎、交易模型识别、评分系统 |
| API 服务 | NestJS (Node.js / TypeScript) | REST API、WebSocket 推送、Agent 调度、LLM 调用编排 |
| 前端 | Next.js 16+ (React / TypeScript) | Web 面板（Dashboard、信号中心、复盘中心等） |
| 数据库 | PostgreSQL 18+ | 主数据库 |
| 缓存 / 队列 | Redis 8+ / BullMQ | K 线缓存、分析快照缓存、异步任务调度 |
| 行情数据源 | 币安 WebSocket API | 实时 K 线订阅 |
| LLM | 暂定Qwen | 通过统一 Adapter 层接入 |
| 推送 | Telegram Bot API | 交易卡片推送、状态提醒 |
| 部署 | Docker + Docker Compose | 本地一键部署 |
| 包管理 | npm (Node) / uv (Python) | 各语言包管理器 |

---

## 2. 选型理由

### 2.1 为什么拆分 Python + NestJS

| 维度 | Python 分析引擎 | NestJS API 服务 |
|------|----------------|----------------|
| 优势 | 丰富的量化生态（pandas/numpy/ta-lib）| 类型安全、模块化、原生异步、WebSocket 支持好 |
| 职责 | 纯计算，仅暴露内部 HTTP 接口 | 所有 HTTP/WS 接口、调度、LLM 编排、推送 |
| 通信 | FastAPI（仅 Docker 内网可达） | 统一对前端和 Telegram 提供服务 |

### 2.2 为什么选 PostgreSQL

- JSONB 原生支持，适合 risk_flags、score_breakdown 等半结构化字段
- 丰富的索引类型（B-tree、GIN、BRIN），适合时序 + 业务混合查询
- 窗口函数和 CTE 支持好，适合复盘统计查询
- 单机性能满足个人系统需求

### 2.3 为什么选 Next.js

- React 生态成熟，组件库丰富
- SSR 支持，首屏加载快
- API Routes 可做 BFF 层
- 与 NestJS TypeScript 生态统一

---

## 3. 系统架构图

```
┌─────────────────────────────────────────────────────────────────┐
│                        Docker Compose                           │
│                                                                 │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐       │
│  │  Next.js      │    │  NestJS      │    │  Python      │       │
│  │  Frontend     │───▶│  API Server  │───▶│  Analysis    │       │
│  │  :3000        │    │  :4000       │    │  Engine      │       │
│  └──────────────┘    └──────┬───────┘    │  :8100       │       │
│                             │            └──────────────┘       │
│                    ┌────────┼────────┐                           │
│                    │        │        │                           │
│               ┌────▼──┐ ┌──▼───┐ ┌──▼──────┐                   │
│               │ Redis  │ │ PG   │ │ BullMQ  │                   │
│               │ :6379  │ │:5432 │ │ Workers │                   │
│               └────────┘ └──────┘ └─────────┘                   │
│                                                                 │
│  外部依赖：                                                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Binance WS   │  │ LLM API      │  │ Telegram Bot │          │
│  │ (K线数据)     │  │ (Claude等)   │  │ (推送)       │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. 服务间通信设计

### 4.1 NestJS → Python 分析引擎

Python 分析引擎运行 FastAPI 服务（仅内部网络），暴露以下内部接口：

```
POST /internal/analyze          # 触发一次完整分析
POST /internal/indicators       # 计算指标快照
POST /internal/structure        # 计算结构快照
POST /internal/environment      # 计算环境快照
POST /internal/signal/detect    # 候选信号识别
POST /internal/signal/score     # 规则评分
```

请求超时：10s，失败重试 1 次。

### 4.2 NestJS → 前端

- REST API：查询类接口
- WebSocket（Socket.io）：实时推送信号变化、环境变化

### 4.3 NestJS → LLM

通过统一 LLM Adapter 层，详见 [LLM 接入设计](08-llm-integration.md)。

### 4.4 NestJS → Telegram

通过 Telegram Bot SDK（grammy / node-telegram-bot-api），推送交易卡片和状态提醒。

---

## 5. 项目目录结构

```
btc-ai-agent/
├── docker-compose.yml
├── .env
├── .env.example
├── services/
│   ├── api/                    # NestJS API 服务
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   └── src/
│   │       ├── modules/
│   │       │   ├── market/     # 行情模块
│   │       │   ├── signal/     # 信号模块
│   │       │   ├── trade/      # 交易模块
│   │       │   ├── review/     # 复盘模块
│   │       │   ├── knowledge/  # 知识库模块
│   │       │   ├── llm/        # LLM 调用模块
│   │       │   ├── alert/      # 推送模块
│   │       │   └── setting/    # 配置模块
│   │       ├── common/
│   │       │   ├── enums/      # 统一枚举定义
│   │       │   ├── guards/     # 鉴权
│   │       │   └── filters/    # 异常处理
│   │       └── worker.ts       # BullMQ Worker 入口
│   ├── analysis/               # Python 分析引擎
│   │   ├── Dockerfile
│   │   ├── pyproject.toml
│   │   └── src/
│   │       ├── api.py          # FastAPI 内部接口
│   │       ├── indicators/     # 指标计算
│   │       ├── structure/      # 结构识别
│   │       ├── environment/    # 环境判断
│   │       ├── models/         # 3 个交易模型
│   │       ├── scoring/        # 评分系统
│   │       └── ws_client.py    # 币安 WS 客户端
│   └── web/                    # Next.js 前端
│       ├── Dockerfile
│       ├── package.json
│       └── src/
│           ├── app/
│           │   ├── page.tsx            # Dashboard
│           │   ├── symbol/[id]/        # 标的详情
│           │   ├── signals/            # 信号中心
│           │   ├── trades/             # 交易记录
│           │   ├── reviews/            # 复盘中心
│           │   └── settings/           # 系统设置
│           └── components/
├── docs/prod/                       # 项目文档
├── scripts/
│   ├── init.sql                # 数据库初始化
│   └── seed.sql                # 测试数据
└── README.md
```

---

## 6. 核心依赖清单

### Python 分析引擎
```
fastapi / uvicorn       # HTTP 服务
pandas / numpy          # 数据处理
ta-lib 或 pandas-ta     # 技术指标
psycopg[binary]         # PostgreSQL 驱动
redis                   # Redis 客户端
httpx                   # HTTP 客户端
websockets              # 币安 WS
pydantic                # 数据校验
```

### NestJS API 服务
```
@nestjs/core            # 框架核心
@nestjs/typeorm / prisma # ORM
@nestjs/websockets      # WebSocket
@nestjs/bull            # BullMQ 集成
ioredis                 # Redis 客户端
@anthropic-ai/sdk       # Claude API
openai                  # OpenAI API
grammy                  # Telegram Bot
class-validator         # 参数校验
```

### Next.js 前端
```
next / react            # 框架
tailwindcss             # 样式
@tanstack/react-query   # 数据请求
recharts / lightweight-charts  # K线图表
socket.io-client        # WebSocket
zustand                 # 状态管理
```
