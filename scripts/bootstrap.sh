#!/usr/bin/env bash
# One-click bootstrap for the ChainPulse AI stack.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m'

log()  { printf "${GREEN}[bootstrap]${NC} %s\n" "$*"; }
warn() { printf "${YELLOW}[bootstrap]${NC} %s\n" "$*"; }
err()  { printf "${RED}[bootstrap]${NC} %s\n" "$*" >&2; }

if ! command -v docker >/dev/null 2>&1; then
  err "docker not found. Please install Docker Desktop or Docker Engine."
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  err "Docker daemon is not running. Start Docker and retry."
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE=(docker-compose)
else
  err "docker compose plugin not found."
  exit 1
fi

if [[ ! -f .env ]]; then
  if [[ -f .env.example ]]; then
    cp .env.example .env
    log "Created .env from .env.example — edit it to set LLM/Telegram keys as needed."
  else
    err ".env.example missing; cannot bootstrap."
    exit 1
  fi
else
  log ".env already exists — reusing."
fi

log "Building and starting services (this can take a few minutes on first run)..."
"${COMPOSE[@]}" up -d --build

log "Waiting for services to become healthy..."
deadline=$(( $(date +%s) + 300 ))
services=(postgres redis analysis api web)
while :; do
  all_ok=1
  for svc in "${services[@]}"; do
    cid=$("${COMPOSE[@]}" ps -q "$svc" || true)
    if [[ -z "$cid" ]]; then all_ok=0; break; fi
    status=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo "unknown")
    if [[ "$status" != "healthy" && "$status" != "running" ]]; then
      all_ok=0
      break
    fi
  done
  if [[ "$all_ok" -eq 1 ]]; then break; fi
  if (( $(date +%s) > deadline )); then
    warn "Timed out waiting for services. Check 'docker compose ps' and logs."
    "${COMPOSE[@]}" ps
    exit 1
  fi
  sleep 3
done

"${COMPOSE[@]}" ps

cat <<'EOF'

╭───────────────────────────────────────────────╮
│  ChainPulse AI is up and running              │
├───────────────────────────────────────────────┤
│  Web:       http://localhost:3000             │
│  API:       http://localhost:4000/api/v1      │
│  Health:    http://localhost:4000/api/v1/health│
│  Postgres:  localhost:5432                    │
│  Redis:     localhost:6379                    │
╰───────────────────────────────────────────────╯

Follow logs:  docker compose logs -f
Stop stack:   docker compose down
EOF
