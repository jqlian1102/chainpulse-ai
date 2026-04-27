#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$ROOT_DIR/scripts/load-env.sh"
load_project_env "$ROOT_DIR/.env"

# 本地开发优先走 localhost，避免未配置 REDIS_URL 时落到 docker hostname。
REDIS_URL_VALUE="${REDIS_URL:-redis://localhost:6379}"
API_DIR="$ROOT_DIR/app/api"

if [[ ! -d "$API_DIR/node_modules" ]]; then
  echo "Missing dependencies in app/api, run: (cd app/api && npm install)" >&2
  exit 1
fi

cd "$API_DIR"

REDIS_URL="$REDIS_URL_VALUE" node <<'NODE'
const { Queue } = require('bullmq');
const IORedis = require('ioredis');

const queueName = 'telegram-summary';
const redisUrl = process.env.REDIS_URL;
const connection = new IORedis(redisUrl, {
  lazyConnect: true,
  connectTimeout: 3000,
  maxRetriesPerRequest: 1,
  retryStrategy: () => null,
});
connection.on('error', () => {
  // 连接失败由主流程统一处理，避免 ioredis 打印未捕获错误事件。
});

async function main() {
  try {
    await connection.connect();
    const queue = new Queue(queueName, { connection });
    const job = await queue.add(
      'telegram.summary.once',
      { reason: 'scheduled' },
      {
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    );
    console.log(`Queued one-off telegram summary job: ${job.id}`);
    await queue.close();
    await connection.quit();
  } catch (error) {
    console.error('Failed to enqueue telegram summary job:', error);
    try {
      await connection.quit();
    } catch {
      // ignore close errors
    }
    process.exit(1);
  }
}

void main();
NODE

echo "Done. If worker is running, Telegram summary will be sent shortly."

WORKER_PID_FILE="$ROOT_DIR/.dev/pids/worker.pid"
if [[ ! -f "$WORKER_PID_FILE" ]] || ! kill -0 "$(cat "$WORKER_PID_FILE")" 2>/dev/null; then
  echo "Warning: worker is not running, queued job will not be consumed yet." >&2
  echo "Run: ./scripts/dev-up.sh (or at least start worker) and trigger again if needed." >&2
fi
