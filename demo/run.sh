#!/usr/bin/env bash
# Offline demo of Tabir: mock Terminal 3 and Cloudflare, no keys, no network,
# no npm install (the mock path imports no dependency).
# Usage: bash demo/run.sh        (TABIR_BAHASA=ms for Malay)
# Needs Node 22.18 or newer on PATH (or TABIR_NODE=/path/to/node).
# Written for bash 3.2 as well (the default bash on macOS).
set -eu

akar="$(cd "$(dirname "$0")/.." && pwd)"
node="${TABIR_NODE:-node}"

# Messages live in cli/bahasa; read one key without needing Node.
mesej() {
  fail="$akar/cli/bahasa/en.json"
  case "${TABIR_BAHASA:-}" in ms|MS|bm|BM) fail="$akar/cli/bahasa/ms.json" ;; esac
  sed -n "s/^ *\"$1\": *\"\(.*\)\",\{0,1\}$/\1/p" "$fail"
}

versi="$("$node" -p 'process.versions.node' 2>/dev/null || true)"
major="${versi%%.*}"
minor="${versi#*.}"; minor="${minor%%.*}"
if [ -z "$versi" ] || [ "$major" -lt 22 ] || { [ "$major" -eq 22 ] && [ "$minor" -lt 18 ]; }; then
  echo "$(mesej demo.perlu_node) (${versi:-none})" >&2
  exit 2
fi

exec "$node" "$akar/demo/jalan.ts" "$@"
