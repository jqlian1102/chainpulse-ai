#!/usr/bin/env bash

set -euo pipefail

load_project_env() {
  local root_dir env_file
  root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  env_file="${1:-$root_dir/.env}"

  if [[ ! -f "$env_file" ]]; then
    echo "Missing env file: $env_file" >&2
    return 1
  fi

  # Parse .env defensively so lines like KEY = \"value\" still work for local startup.
  eval "$(
    python3 - "$env_file" <<'PY'
import re
import shlex
import sys

path = sys.argv[1]
pattern = re.compile(r'^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$')

with open(path, 'r', encoding='utf-8') as handle:
    for raw_line in handle:
        line = raw_line.strip()
        if not line or line.startswith('#'):
            continue

        match = pattern.match(line)
        if not match:
            continue

        key, value = match.groups()
        value = value.strip()
        quoted_match = re.match(r"""^(["'])(.*)\1(?:\s+#.*)?$""", value)

        if quoted_match:
            value = quoted_match.group(2)
        else:
            value = re.sub(r'\s+#.*$', '', value).strip()

        print(f'export {key}={shlex.quote(value)}')
PY
  )"
}
