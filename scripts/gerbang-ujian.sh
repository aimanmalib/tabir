#!/usr/bin/env bash
# Full test gate: Rust contract + TypeScript workspaces + secret scan.
# Runs on CI and locally. No network calls to Terminal 3 or Cloudflare, no keys.
set -euo pipefail

# Git hooks export GIT_DIR and friends; tests that run git must not see them.
while IFS= read -r v; do unset "$v"; done < <(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p')

cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$PATH"
JOBS="${GERBANG_JOBS:-2}"

langkah() { printf '\n== %s\n' "$*"; }

# --- Rust toolchain -----------------------------------------------------------
if ! command -v cargo >/dev/null 2>&1; then
  langkah "install rustup (minimal profile)"
  curl --proto '=https' --tlsv1.2 -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal --no-modify-path
fi
if command -v rustup >/dev/null 2>&1; then
  rustup target list --installed | grep -qx wasm32-wasip2 || rustup target add wasm32-wasip2
  for c in rustfmt clippy; do
    rustup component list --installed | grep -q "^$c" || rustup component add "$c"
  done
fi

langkah "cargo fmt --check"
cargo fmt --all -- --check

langkah "cargo clippy (native, all targets)"
cargo clippy -j "$JOBS" --locked --all-targets -- -D warnings

langkah "cargo clippy (wasm32-wasip2)"
cargo clippy -j "$JOBS" --locked --target wasm32-wasip2 -p tabir-cf -p tabir-semak -- -D warnings

langkah "cargo test"
cargo test -j "$JOBS" --locked -q

langkah "build contract components"
cargo build -j "$JOBS" --locked --target wasm32-wasip2 --release -p tabir-cf -p tabir-semak
for nama in tabir_cf tabir_semak; do
  wasm="${CARGO_TARGET_DIR:-target}/wasm32-wasip2/release/$nama.wasm"
  # A component starts with "\0asm" followed by version 0x0d 0x00 and layer 0x01 0x00.
  [ "$(head -c 8 "$wasm" | od -An -tx1 | tr -d ' \n')" = "0061736d0d000100" ] || { echo "not a WASM component: $wasm"; exit 1; }
  echo "component: $wasm ($(wc -c <"$wasm") bytes)"
done
# The public check must stay unable to reach the sealed tokens.
if grep -aq 'host:interfaces/kv-store' "$wasm"; then echo "tabir-semak imports the key-value store"; exit 1; fi

# --- TypeScript workspaces ----------------------------------------------------
if compgen -G "cli/package.json" >/dev/null || compgen -G "pengawal/package.json" >/dev/null || compgen -G "papan/package.json" >/dev/null; then
  langkah "npm lint / typecheck / test"
  npm run --if-present lint
  npm run --if-present typecheck
  npm run --if-present test
else
  langkah "no TypeScript workspace yet"
fi

# --- Secret scan --------------------------------------------------------------
langkah "secret scan"
in_git=0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 && in_git=1
if command -v gitleaks >/dev/null 2>&1; then
  if [ "$in_git" = 1 ]; then
    gitleaks git --no-banner --redact .
  else
    gitleaks dir --no-banner --redact .
  fi
else
  # Fallback: tracked files only. Bearer tokens, Cloudflare-style tokens in
  # assignments, private keys, 32-byte hex keys.
  pola='(Bearer [A-Za-z0-9_-]{30,}|(CF|CLOUDFLARE)_[A-Z_]*(TOKEN|KEY)[[:space:]]*[=:][[:space:]]*["'"'"']?[A-Za-z0-9_-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|0x[0-9a-fA-F]{64})'
  if [ "$in_git" = 1 ]; then
    senarai() { git ls-files -z; }
  else
    senarai() { find . -path ./target -prune -o -path ./node_modules -prune -o -type f -print0; }
  fi
  if senarai | xargs -0 grep -nIE "$pola" -- 2>/dev/null; then
    echo "possible secret in tracked files (see above)"
    exit 1
  fi
  echo "no matches"
fi

langkah "gate passed"
