#!/usr/bin/env bash

set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$root_dir/scripts/load-env.sh"
load_project_env "$root_dir/.env"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is not configured." >&2
  exit 1
fi

echo "Clearing runtime tables while preserving symbols and system settings..."
psql "$DATABASE_URL" -f "$root_dir/scripts/clear-runtime-data.sql"
echo "Runtime data cleared."
