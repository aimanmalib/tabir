#!/usr/bin/env bash
# Shared by deploy.sh (dashboard) and semak.sh (public domain check): messages, host values, health, Traefik route.
# Sourced, never run. The caller sets D (this folder).
say() { echo "▸ $*"; }
warn() { echo "⚠ $*" >&2; }

muat_hos() {  # muat_hos <variable>…: read the host file and stop unless every named value is set
  local fail="${TABIR_PAPAN_ENV:-$D/hos.env}" v
  [ -r "$fail" ] || { warn "missing $fail (copy deploy/hos.env.contoh)"; exit 2; }
  set -a
  # shellcheck disable=SC1090
  . "$fail"
  set +a
  for v in "$@"; do
    [ -n "${!v:-}" ] || { warn "$v is empty in $fail"; exit 2; }
  done
}

pasang_laluan() {  # pasang_laluan <template> <route file>: fill in the host and copy it to the folder Traefik watches
  local t sasaran="$TABIR_PAPAN_PROKSI_FOLDER/$2"
  t="$(mktemp)"
  sed "s/@HOS@/$TABIR_PAPAN_HOS/g" "$D/$1" > "$t"
  if docker exec "$TABIR_PAPAN_PROKSI" cat "$sasaran" 2>/dev/null | cmp -s - "$t"; then
    say "route unchanged"
  else
    docker cp "$t" "$TABIR_PAPAN_PROKSI:$sasaran" || { rm -f "$t"; return 1; }
    say "route installed ($2)"
  fi
  rm -f "$t"
}

buang_laluan() { docker exec "$TABIR_PAPAN_PROKSI" rm -f "$TABIR_PAPAN_PROKSI_FOLDER/$1"; }

sihat() {  # sihat <container>: wait up to a minute for its health check
  local s=none
  for _ in $(seq 1 30); do
    s=$(docker inspect -f '{{.State.Health.Status}}' "$1" 2>/dev/null || echo none)
    [ "$s" = healthy ] && return 0
    sleep 2
  done
  warn "container is $s"; return 1
}

ruang() {  # ruang <GB>: refuse to deploy on a full disk
  local bebas
  bebas=$(df -BG --output=avail / | tail -1 | tr -dc 0-9)
  [ "$bebas" -ge "$1" ] || { warn "only ${bebas} GB free on / (need $1)"; return 1; }
}
