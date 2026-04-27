# Docker 部署方案

## 1. 服务容器规划

| 容器 | 镜像 | 端口 | 说明 |
|------|------|------|------|
| postgres | postgres:15-alpine | 5432 | 主数据库 |
| redis | redis:8-alpine | 6379 | 缓存 + BullMQ 队列 |
| api | 自建（NestJS） | 4000 | API 服务 |
| analysis | 自建（Python） | 8100 | 分析引擎（仅内部访问） |
| web | 自建（Next.js） | 3000 | 前端 |
| worker | 自建（NestJS） | - | BullMQ Worker（异步任务，无外部端口） |

---

## 2. docker-compose.yml

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: btc_agent
      POSTGRES_USER: agent
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./scripts/init.sql:/docker-entrypoint-initdb.d/01-init.sql
      - ./scripts/seed.sql:/docker-entrypoint-initdb.d/02-seed.sql
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U agent -d btc_agent"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  redis:
    image: redis:8-alpine
    ports:
      - "6379:6379"
    volumes:
      - redisdata:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  analysis:
    build:
      context: ./services/analysis
      dockerfile: Dockerfile
    environment:
      - DATABASE_URL=postgresql://agent:${DB_PASSWORD}@postgres:5432/btc_agent
      - REDIS_URL=redis://redis:6379
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    expose:
      - "8100"
    restart: unless-stopped

  api:
    build:
      context: ./services/api
      dockerfile: Dockerfile
    environment:
      - DATABASE_URL=postgresql://agent:${DB_PASSWORD}@postgres:5432/btc_agent
      - REDIS_URL=redis://redis:6379
      - ANALYSIS_ENGINE_URL=http://analysis:8100
      - LLM_API_KEY=${LLM_API_KEY}
      - LLM_BACKUP_API_KEY=${LLM_BACKUP_API_KEY}
      - TELEGRAM_BOT_TOKEN=${TELEGRAM_BOT_TOKEN}
      - TELEGRAM_CHAT_ID=${TELEGRAM_CHAT_ID}
      - JWT_SECRET=${JWT_SECRET}
    ports:
      - "4000:4000"
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      analysis:
        condition: service_started
    restart: unless-stopped

  worker:
    build:
      context: ./services/api
      dockerfile: Dockerfile
    command: ["node", "dist/worker.js"]
    environment:
      - DATABASE_URL=postgresql://agent:${DB_PASSWORD}@postgres:5432/btc_agent
      - REDIS_URL=redis://redis:6379
      - LLM_API_KEY=${LLM_API_KEY}
      - LLM_BACKUP_API_KEY=${LLM_BACKUP_API_KEY}
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped

  web:
    build:
      context: ./services/web
      dockerfile: Dockerfile
    environment:
      - NEXT_PUBLIC_API_URL=http://localhost:4000
    ports:
      - "3000:3000"
    depends_on:
      - api
    restart: unless-stopped

volumes:
  pgdata:
  redisdata:
```

---

## 3. 环境变量（.env）

```env
# ========================
# 数据库
# ========================
DB_PASSWORD=your_secure_password

# ========================
# LLM API
# ========================
LLM_API_KEY=sk-ant-xxx          # Claude API Key（主模型）
LLM_BACKUP_API_KEY=sk-xxx       # OpenAI API Key（备用模型）

# ========================
# Telegram
# ========================
TELEGRAM_BOT_TOKEN=xxx
TELEGRAM_CHAT_ID=xxx

# ========================
# Auth
# ========================
JWT_SECRET=your_jwt_secret
```

> **安全提示**：`.env` 文件必须加入 `.gitignore`，不提交到版本库。

---

## 4. 项目目录结构

```
btc-ai-agent/
├── docker-compose.yml
├── .env                        # 环境变量（不提交）
├── .env.example                # 环境变量模板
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
├── docs/prod/                       # 设计文档
├── scripts/
│   ├── init.sql                # 数据库建表
│   └── seed.sql                # 初始数据
└── data/
    └── fallback/               # 数据库写入失败时的本地备份
```

---

## 5. Dockerfile 参考

### 5.1 Python 分析引擎

```dockerfile
FROM python:3.11-slim

WORKDIR /app

# 安装系统依赖（ta-lib 需要）
RUN apt-get update && apt-get install -y \
    gcc g++ make wget \
    && wget http://prdownloads.sourceforge.net/ta-lib/ta-lib-0.4.0-src.tar.gz \
    && tar -xzf ta-lib-0.4.0-src.tar.gz \
    && cd ta-lib && ./configure --prefix=/usr && make && make install \
    && cd .. && rm -rf ta-lib ta-lib-0.4.0-src.tar.gz \
    && apt-get purge -y gcc g++ make wget \
    && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml .
RUN pip install --no-cache-dir .

COPY src/ ./src/

EXPOSE 8100

CMD ["uvicorn", "src.api:app", "--host", "0.0.0.0", "--port", "8100"]
```

### 5.2 NestJS API 服务

```dockerfile
FROM node:24 AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24

WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

EXPOSE 4000

CMD ["node", "dist/main.js"]
```

### 5.3 Next.js 前端

```dockerfile
FROM node:24 AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24

WORKDIR /app
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

EXPOSE 3000

CMD ["npm", "start"]
```

---

## 6. 启动命令

```bash
# 首次启动
cp .env.example .env
# 编辑 .env，填入 API Key、Telegram Token 等

# 启动所有服务
docker compose up -d

# 查看服务状态
docker compose ps

# 查看日志
docker compose logs -f api
docker compose logs -f analysis
docker compose logs -f worker

# 仅重建某个服务
docker compose up -d --build api

# 停止所有服务
docker compose down

# 清除数据并重建（⚠️ 会丢失所有数据）
docker compose down -v
docker compose up -d
```

---

## 7. 数据持久化

| 数据 | 存储位置 | 说明 |
|------|---------|------|
| PostgreSQL 数据 | Docker volume `pgdata` | 服务停止不丢失 |
| Redis 数据 | Docker volume `redisdata` | AOF 持久化 |
| 降级备份文件 | `./data/fallback/` | 主机目录挂载 |

---

## 8. 网络拓扑

```
外部网络
  │
  ├─ :3000 ──→ [web]          Next.js 前端
  ├─ :4000 ──→ [api]          NestJS API
  │                │
Docker 内部网络    │
  │                ├──→ [analysis:8100]   Python 分析引擎
  │                ├──→ [postgres:5432]   数据库
  │                └──→ [redis:6379]      缓存 + 队列
  │
  ├─ [worker] ──→ [redis:6379]          BullMQ 消费
  │           ──→ [postgres:5432]       数据读写
  │
  └─ [analysis] ──→ [postgres:5432]     数据读写
                ──→ [redis:6379]        缓存
                ──→ 币安 WS（外部）      数据采集
```

> `analysis` 的 8100 端口仅通过 `expose` 暴露给 Docker 内部网络，外部不可直接访问。
