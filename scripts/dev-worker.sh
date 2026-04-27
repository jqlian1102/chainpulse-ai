#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$ROOT_DIR/scripts/load-env.sh"
load_project_env

cd "$ROOT_DIR"
npm --prefix app/api run build
exec node app/api/dist/worker.js
