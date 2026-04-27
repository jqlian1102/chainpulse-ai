# BTC / ETH 行情 AI Agent 系统总文档索引

> 版本：v2.0
> 更新日期：2026-04-08
>
> 本文档为系统设计的轻量索引。所有详细内容已拆分为独立文档，位于 `docs/prod/` 目录下。
> 修改时请直接修改对应的子文档，不再维护合并版。

---

## 系统简介

面向个人使用的 BTC / ETH 合约交易 AI Agent 系统，具备多周期行情分析、市场环境识别、候选信号识别与评分、LLM 裁决与表达、自动推送、交易记录、复盘与知识沉淀能力。

**技术栈**：Python 3.13+（FastAPI）+ NestJS（TypeScript）+ Next.js 16+ + PostgreSQL 18+ + Redis 8+ + Docker

**数据源**：币安 Futures WebSocket

---

## 文档目录

| 编号 | 文档 | 内容 |
|------|------|------|
| 01 | [PRD](01-prd.md) | 项目背景、目标、定位、边界、设计原则、版本规划 |
| 02 | [技术架构](02-technical-architecture.md) | 技术选型、架构图、服务通信、项目目录、依赖列表 |
| 03 | [数据采集与调度](03-data-pipeline.md) | 币安 WS 订阅、K 线收盘检测、历史补全、连接管理、Redis 缓存 |
| 04 | [全局枚举](04-enums.md) | 环境标签、Context 标签、信号状态、评分枚举等统一定义 |
| 05 | [交易模型](05-trading-models.md) | 趋势回踩、结构突破、假突破反转三个核心模型的详细规则 |
| 06 | [信号生命周期](06-signal-lifecycle.md) | 13 状态状态机、15 条转换规则、特殊路径、事件记录 |
| 07 | [评分体系](07-scoring-system.md) | 5 维度 100 分制、各模型权重配置、分级标准、final_score 计算 |
| 08 | [LLM 接入](08-llm-integration.md) | 6 个 LLM 节点、Adapter 层、降级与熔断、输出校验、成本控制 |
| 09 | [Prompt 模板](09-prompt-templates.md) | 6 个 LLM Prompt 正式版（含输入输出 Schema、校验规则） |
| 10 | [API 设计](10-api-design.md) | REST API 规范、8 组端点、WebSocket 事件、错误码 |
| 11 | [数据库设计](11-database-schema.md) | 15 张 PostgreSQL 表、索引策略、初始数据 |
| 12 | [页面结构](12-page-structure.md) | 7 个页面设计、数据来源、交互逻辑、通用组件 |
| 13 | [Agent 编排](13-agent-orchestration.md) | 4 个规则 Agent + 3 个 LLM Agent、编排流程、触发机制 |
| 14 | [异常处理](14-error-handling.md) | 数据源/分析/LLM/推送/数据库异常的处理与降级策略 |
| 15 | [Docker 部署](15-docker-deployment.md) | 6 个容器、docker-compose.yml、Dockerfile、启动命令 |
| 16 | [实施计划](16-implementation-plan.md) | 四阶段开发路线、任务清单、验收标准 |

---

## Source of Truth 约定

| 内容 | 唯一来源 |
|------|---------|
| 枚举值定义 | [04-enums.md](04-enums.md) |
| 数据库表结构 | [11-database-schema.md](11-database-schema.md) |
| API 接口规范 | [10-api-design.md](10-api-design.md) |
| Prompt 模板 | [09-prompt-templates.md](09-prompt-templates.md) |

---

## 阅读顺序建议

**了解产品** → 01 → 05 → 07
**了解架构** → 02 → 03 → 13
**了解实现** → 04 → 06 → 08 → 09 → 10 → 11 → 12
**了解运维** → 14 → 15 → 16

---


