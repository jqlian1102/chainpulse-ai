# ChainPulse AI 链势智判

面向 BTC / ETH 合约交易场景的 AI 决策辅助系统。它不替你下单，而是帮助你更快看清市场环境、识别候选机会、完成信号裁决，并把后续复盘沉淀下来。

ChainPulse AI 关注的是一个交易者每天都会重复遇到的问题：

- 行情在动，但很难快速判断当前是趋势延续、结构突破，还是假突破反转
- 看到了候选机会，但缺少一个稳定、可复用的分析框架
- 做完交易后，经验散落在聊天记录和脑海里，难以持续沉淀

这个项目把这些环节串成了一条完整链路：

1. 实时采集 Binance Futures 行情
2. 生成指标、结构、环境等多周期快照
3. 识别候选信号并进行规则评分
4. 用 LLM 对高质量信号做裁决、解释和摘要
5. 通过 Web 与 Telegram 进行展示和提醒
6. 为交易复盘和知识沉淀预留完整后端能力

## 核心能力

### 多周期市场分析

- 支持 BTC / ETH 多周期行情观察
- 提供 EMA、ATR、波动率、斜率等指标快照
- 提供高低点、支撑阻力、结构突破等结构判断
- 提供多周期环境标签与风险标记

### 信号识别与裁决

- 内置趋势回踩、结构突破、假突破反转等候选模型
- 先走规则评分，再进入 LLM 裁决，降低纯模型幻觉风险
- 支持市场摘要、信号判断、信号卡片、不做单解释等节点

### 提醒与可视化

- Web 控制台可查看环境、信号、分析状态和诊断信息
- Telegram 可在满足阈值时推送交易提醒
- 支持手动触发分析与查看任务结果

### 复盘与知识沉淀

- 后端保留交易记录、单笔复盘、周期复盘、知识提炼能力
- 适合把“这次为什么做 / 为什么不做 / 做完结果如何”沉淀成长期资产

## 适合谁

- 想把 BTC / ETH 交易判断流程做得更系统化的个人交易者
- 需要一套“先分析、再裁决、再提醒、再复盘”工作流的研究型用户
- 想在自己的策略研究中接入 LLM 辅助解释与总结能力的开发者

## 不适合什么场景

- 不是自动交易机器人
- 不直接连接交易所下单
- 不做资金托管
- 当前不做回测框架
- 当前不做多用户/JWT 账户体系
- 当前仅支持 `BTCUSDT` 与 `ETHUSDT`

## 你能看到什么

当前前端主要提供以下页面：

- `Dashboard`：查看系统状态、市场摘要、环境快照和高优先级信号
- `Diagnostics`：查看 WS/REST 数据源状态、错误和刷新延迟
- `Signals`：查看信号列表、手动重算、任务状态和分析结果摘要
- `Signal Detail`：查看多周期上下文、评分拆解和生命周期事件
- `Settings`：查看当前启用状态、阈值和部分系统配置

## Quick Start

### 方式一：Docker 一键启动

安装 Docker Desktop 或 Docker Engine 后，在仓库根目录执行：

```bash
./scripts/bootstrap.sh
```

脚本会自动完成：

1. 检查 Docker 运行状态
2. 若无 `.env` 则从 `.env.example` 创建
3. 构建并启动 `postgres`、`redis`、`analysis`、`migrate`、`api`、`worker`、`web`
4. 等待主要服务健康后输出访问地址

常用命令：

```bash
make up
make ps
make logs
make migrate
make down
make clean
make rebuild
```

### 方式二：本地开发启动

```bash
./scripts/dev-up.sh
./scripts/dev-status.sh
./scripts/dev-down.sh
```

如果你想快速看到完整页面效果，建议再注入一份演示数据：

```bash
./scripts/dev-seed-demo-data.sh full
```

## 默认访问地址

- Web: `http://localhost:3000`
- API: `http://localhost:4000/api/v1`
- Analysis Health: `http://localhost:8100/health`

## 本地测试令牌

本地默认 Bearer Token：

```text
btc-agent-local-test-token
```

如果 `.env` 配置了 `API_AUTH_TOKEN`，则以环境变量为准。

## 推荐体验路径

如果你是第一次打开这个项目，推荐按下面顺序体验：

1. 启动系统并打开首页
2. 看 `Dashboard` 中的 BTC / ETH 环境快照和市场摘要
3. 进入 `Signals` 查看当前候选信号与评分结果
4. 手动触发一次分析，观察任务状态变化
5. 打开某条信号详情，查看多周期上下文和生命周期事件
6. 根据需要接入 Telegram，验证提醒链路

## 技术架构概览

项目由三个核心服务组成：

- `app/analysis`：Python + FastAPI，负责行情处理、指标计算、结构识别、环境判断和信号识别
- `app/api`：NestJS，负责 REST API、LLM 编排、信号生命周期、推送和异步任务
- `app/web`：Next.js，负责控制台页面展示与交互

基础设施使用：

- PostgreSQL：结构化业务数据
- Redis + BullMQ：缓存、队列与异步任务
- Binance Futures WebSocket：实时行情主通道

## 文档入口

推荐先读：

- [系统总览](docs/sys/01-系统总览.md)
- [功能说明（详细版）](docs/sys/07-功能说明.md)
- [操作文档（详细版）](docs/sys/08-操作文档.md)
- [排障与运行状态说明](docs/sys/05-排障与运行状态说明.md)

完整索引：

- [docs/README.md](docs/README.md)
