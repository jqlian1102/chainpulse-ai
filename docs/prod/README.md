# BTC / ETH 行情 AI Agent 系统 - 项目文档索引

> 版本：v2.0
> 更新日期：2026-04-08

## 文档结构

```
docs/prod/
├── README.md                       # 本文件：文档索引
├── 01-prd.md                       # 产品需求文档
├── 02-technical-architecture.md    # 技术架构与选型
├── 03-data-pipeline.md             # 数据采集与调度设计
├── 04-enums.md                     # 全局枚举定义
├── 05-trading-models.md            # 3 个核心交易模型规则
├── 06-signal-lifecycle.md          # 信号生命周期状态机
├── 07-scoring-system.md            # 统一评分体系
├── 08-llm-integration.md          # LLM 接入设计
├── 09-prompt-templates.md          # Prompt 模板正式版
├── 10-api-design.md                # 核心 API 设计
├── 11-database-schema.md           # 数据库表设计
├── 12-page-structure.md            # 页面结构设计
├── 13-agent-orchestration.md       # Agent 编排设计
├── 14-error-handling.md            # 异常处理与降级设计
├── 15-docker-deployment.md         # Docker 部署方案
└── 16-implementation-plan.md       # 开发实施计划
```

## 阅读顺序建议

### 了解产品
1. [PRD](01-prd.md) - 产品背景、目标、边界
2. [交易模型](05-trading-models.md) - 3 个核心模型的详细规则
3. [评分体系](07-scoring-system.md) - 统一 5 维度评分框架

### 了解架构
4. [技术架构](02-technical-architecture.md) - 技术选型、架构图、服务通信
5. [数据管道](03-data-pipeline.md) - 币安 WS 接入、K 线收盘驱动
6. [Agent 编排](13-agent-orchestration.md) - 规则 Agent 与 LLM Agent 的协作流程

### 了解实现
7. [全局枚举](04-enums.md) - 所有模块共享的枚举值
8. [信号生命周期](06-signal-lifecycle.md) - 状态机设计
9. [LLM 接入](08-llm-integration.md) - 节点设计、Adapter、降级
10. [Prompt 模板](09-prompt-templates.md) - 6 个 LLM Prompt 正式版
11. [API 设计](10-api-design.md) - REST API + WebSocket
12. [数据库](11-database-schema.md) - PostgreSQL 表结构
13. [页面结构](12-page-structure.md) - Next.js 前端页面

### 了解运维
14. [异常处理](14-error-handling.md) - 降级、熔断、重试
15. [Docker 部署](15-docker-deployment.md) - 容器规划、docker-compose、一键启动
16. [实施计划](16-implementation-plan.md) - 分阶段开发路线

## 文档约定

- 所有文档中的枚举值以 [04-enums.md](04-enums.md) 为唯一 source of truth
- 所有数据表设计以 [11-database-schema.md](11-database-schema.md) 为唯一 source of truth
- 所有 API 接口以 [10-api-design.md](10-api-design.md) 为唯一 source of truth
- 所有 Prompt 模板以 [09-prompt-templates.md](09-prompt-templates.md) 为唯一 source of truth
- 修改时只改对应的子文档，不维护合并版
