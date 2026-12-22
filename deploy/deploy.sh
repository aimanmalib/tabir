#!/usr/bin/env bash
# Publish the live dashboard: build it from Terminal 3, serve it from the tabir-papan container, route it through Traefik.
#   deploy/deploy.sh            build → container → route → check the public address (retries for up to two minutes)
#   deploy/deploy.sh --jana     rebuild the pages only (the hourly job); the running container serves them at once
#   deploy/deploy.sh --status   exit 0 only when the container is healthy and the public pages answer 200 with live data
#   deploy/deploy.sh --undur    take it down: remove the container and the route (the built pages stay on disk)
# With TABIR_PAPAN_PURGE=1 every good build ends with deploy/purge.sh: changed static files only, fail-open.
# Host values live in deploy/hos.env (not tracked; see deploy/hos.env.contoh).
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$D/.." && pwd)"
HOS_ENV="${TABIR_PAPAN_ENV:-$D/hos.env}"
CTR=tabir-papan
LALUAN=tabir-papan.yaml
HALAMAN=("" ms/ check/ ms/check/ data.json robots.txt og.png kad.png)
MEDIA=reel.mp4  # optional post media (TABIR_PAPAN_MEDIA): served for social APIs that need an https URL, never linked
CUBAAN="${TABIR_PAPAN_CUBAAN:-12}"
JEDA="${TABIR_PAPAN_JEDA:-10}"

say() { echo "▸ $*"; }
warn() { echo "⚠ $*" >&2; }

[ -r "$HOS_ENV" ] || { warn "missing $HOS_ENV (copy deploy/hos.env.contoh)"; exit 2; }
set -a; # shellcheck disable=SC1090
. "$HOS_ENV"; set +a
for v in TABIR_PAPAN_HOS TABIR_PAPAN_KELUARAN TABIR_PAPAN_RANGKAIAN TABIR_PAPAN_PROKSI TABIR_PAPAN_PROKSI_FOLDER TABIR_PAPAN_NODE; do
  [ -n "${!v:-}" ] || { warn "$v is empty in $HOS_ENV"; exit 2; }
done
HOS="$TABIR_PAPAN_HOS"
DC=(docker compose -p tabir-papan --project-directory "$D" -f "$D/compose.yaml")

kod() { curl -s -o /dev/null -m 20 -w '%{http_code}' "https://$HOS/$1" || echo 000; }
contoh() { curl -s -m 20 "https://$HOS/" | grep -c -i -F 'Sample data' || true; }

jana() {  # writes through a temporary folder and swaps it in; a failed build leaves the served pages untouched
  mkdir -p "$TABIR_PAPAN_KELUARAN"
  (cd "$REPO" && nice "$TABIR_PAPAN_NODE" papan/jana.js --t3 --keluar "$TABIR_PAPAN_KELUARAN")
  local p
  for p in "${HALAMAN[@]}"; do  # a page the public check asks for must exist before the build counts as good
    [[ -z "$p" || "$p" == */ ]] || continue
    [ -s "$TABIR_PAPAN_KELUARAN/${p}index.html" ] || { warn "no ${p}index.html in $TABIR_PAPAN_KELUARAN"; return 1; }
  done
  ! grep -q -i -F 'Sample data' "$TABIR_PAPAN_KELUARAN/index.html" || { warn "built page carries the sample banner"; return 1; }
  media
  purge
}

purge() {  # opt-in; never fails the build: a missing zone or a failed purge is a warning and the next build tries again
  [ "${TABIR_PAPAN_PURGE:-}" = 1 ] || return 0
  [ -n "${TABIR_PAPAN_PURGE_ZON:-}" ] || { warn "TABIR_PAPAN_PURGE=1 but TABIR_PAPAN_PURGE_ZON is empty: no purge"; return 0; }
  local tabir=("$TABIR_PAPAN_NODE" "$REPO/cli/bin/tabir.mjs")
  [ -z "${TABIR_PAPAN_TABIR:-}" ] || tabir=("$TABIR_PAPAN_TABIR")
  bash "$D/purge.sh" "$TABIR_PAPAN_KELUARAN" "https://$HOS/" "$TABIR_PAPAN_PURGE_ZON" -- "${tabir[@]}" \
    || warn "purge step stopped (exit $?); the pages are built"
  return 0
}

media() {  # after a good build only: copy TABIR_PAPAN_MEDIA in as $MEDIA (temp name, then rename); unset = remove it
  local sasaran="$TABIR_PAPAN_KELUARAN/$MEDIA" sementara
  if [ -z "${TABIR_PAPAN_MEDIA:-}" ]; then rm -f "$sasaran"; return 0; fi
  [ -r "$TABIR_PAPAN_MEDIA" ] || { warn "TABIR_PAPAN_MEDIA is not readable: $TABIR_PAPAN_MEDIA"; return 1; }
  cmp -s "$TABIR_PAPAN_MEDIA" "$sasaran" 2>/dev/null && return 0
  sementara="$TABIR_PAPAN_KELUARAN/.$MEDIA.$$"
  install -m 0644 "$TABIR_PAPAN_MEDIA" "$sementara" && mv -f "$sementara" "$sasaran"
}

laluan() {  # the route file Traefik watches, with this host filled in
  sed "s/@HOS@/$HOS/g" "$D/traefik.yaml.templat"
}

pasang_laluan() {
  if docker exec "$TABIR_PAPAN_PROKSI" cat "$TABIR_PAPAN_PROKSI_FOLDER/$LALUAN" 2>/dev/null | cmp -s - <(laluan); then
    say "route unchanged"; return 0
  fi
  local t; t="$(mktemp)"; laluan > "$t"
  docker cp "$t" "$TABIR_PAPAN_PROKSI:$TABIR_PAPAN_PROKSI_FOLDER/$LALUAN"; rm -f "$t"
  say "route installed ($LALUAN)"
}

sihat() {
  local i s
  for i in $(seq 1 30); do
    s=$(docker inspect -f '{{.State.Health.Status}}' "$CTR" 2>/dev/null || echo none)
    [ "$s" = healthy ] && return 0
    sleep 2
  done
  warn "container is $s"; return 1
}

sahkan() {  # Traefik reloads the route and the certificate may be issued on the first request: retry, do not give up at once
  local i p ok
  for i in $(seq 1 "$CUBAAN"); do
    ok=1
    for p in "${HALAMAN[@]}"; do [ "$(kod "$p")" = 200 ] || ok=0; done
    [ "$ok" = 1 ] && [ "$(contoh)" = 0 ] && { say "public: ${HALAMAN[*]} = 200, live data (try $i)"; return 0; }
    sleep "$JEDA"
  done
  warn "public check failed: $(for p in "${HALAMAN[@]}"; do printf '/%s=%s ' "$p" "$(kod "$p")"; done)"
  return 1
}

status() {
  local s rc=0 p k
  s=$(docker inspect -f '{{.Config.Image}} {{.State.Health.Status}}' "$CTR" 2>/dev/null || echo none)
  echo "container: $CTR $s"; [[ "$s" == *" healthy" ]] || rc=1
  echo "dns      : $(dig +short "$HOS" @1.1.1.1 | head -1 | grep -c . || true) answer(s)"
  for p in "${HALAMAN[@]}"; do k=$(kod "$p"); echo "public   : /$p $k"; [ "$k" = 200 ] || rc=1; done
  [ "$(contoh)" = 0 ] || { echo "public   : sample banner shown"; rc=1; }
  echo "built    : $(date -u -r "$TABIR_PAPAN_KELUARAN/data.json" +%FT%TZ 2>/dev/null || echo never)"
  return "$rc"
}

case "${1:-}" in
  --status) status; exit $? ;;
  --jana) jana; exit $? ;;
  --undur)
    "${DC[@]}" down -v >/dev/null 2>&1 || true
    docker exec "$TABIR_PAPAN_PROKSI" rm -f "$TABIR_PAPAN_PROKSI_FOLDER/$LALUAN" || true
    say "container and route removed (pages kept in $TABIR_PAPAN_KELUARAN)"; exit 0 ;;
  "") ;;
  *) echo "usage: $0 [--status|--jana|--undur]" >&2; exit 2 ;;
esac

bebas=$(df -BG --output=avail / | tail -1 | tr -dc 0-9)
[ "$bebas" -ge 8 ] || { warn "only ${bebas} GB free on / (need 8)"; exit 1; }
[ -n "$(dig +short "$HOS" @1.1.1.1)" ] || { warn "$HOS does not resolve yet: add the DNS record first (one unresolved name breaks every certificate on the router)"; exit 1; }

say "1/4 build the pages"
jana
say "2/4 container"
"${DC[@]}" up -d --remove-orphans >/dev/null
docker exec "$CTR" nginx -t -q && docker exec "$CTR" nginx -s reload
sihat || { warn "container unhealthy — taking it down"; "$0" --undur || true; exit 1; }
say "3/4 route"
pasang_laluan
say "4/4 public check"
sahkan || { warn "not reachable — undo with: $0 --undur"; exit 1; }
say "✓ live at https://$HOS/ · undo: $0 --undur"
