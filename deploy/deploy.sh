#!/usr/bin/env bash
# Publish the live dashboard: build it from Terminal 3, serve it from the tabir-papan container, route it through Traefik.
#   deploy/deploy.sh            build → container → route → check the public address (retries for up to two minutes)
#   deploy/deploy.sh --jana     rebuild the pages only (the hourly job); the running container serves them at once
#   deploy/deploy.sh --status   exit 0 only when the container is healthy and the public pages answer 200 with live data
#   deploy/deploy.sh --undur    take it down: remove the container and the route (the built pages stay on disk)
# With TABIR_PAPAN_PURGE=1 every good build ends with deploy/purge.sh: changed static files only, fail-open.
# The public domain check behind /check/ is a separate service: deploy/semak.sh.
# Host values live in deploy/hos.env (not tracked; see deploy/hos.env.contoh).
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$D/.." && pwd)"
CTR=tabir-papan
LALUAN=tabir-papan.yaml
HALAMAN=("" ms/ check/ ms/check/ check/watch/ ms/check/watch/ data.json robots.txt llms.txt sitemap.xml og.png kad.png kad-semak-en.png kad-semak-ms.png)
# Optional post media, served for social APIs that need an https URL, never linked: <name in the folder>=<host variable>
MEDIA=(reel.mp4=TABIR_PAPAN_MEDIA check.mp4=TABIR_PAPAN_MEDIA_SEMAK check-4x5.mp4=TABIR_PAPAN_MEDIA_SEMAK_4X5
  check.jpg=TABIR_PAPAN_MEDIA_SEMAK_KULIT pantau.jpg=TABIR_PAPAN_MEDIA_PANTAU)
CUBAAN="${TABIR_PAPAN_CUBAAN:-12}"
JEDA="${TABIR_PAPAN_JEDA:-10}"

# shellcheck source=deploy/bersama.sh
. "$D/bersama.sh"
muat_hos TABIR_PAPAN_HOS TABIR_PAPAN_KELUARAN TABIR_PAPAN_RANGKAIAN TABIR_PAPAN_PROKSI TABIR_PAPAN_PROKSI_FOLDER TABIR_PAPAN_NODE
HOS="$TABIR_PAPAN_HOS"
DC=(docker compose -p tabir-papan --project-directory "$D" -f "$D/compose.yaml")

kod() { curl -s -o /dev/null -m 20 -w '%{http_code}' "https://$HOS/$1" || echo 000; }
tiada() {  # 1 when an address that does not exist answers 404 with our own page, in both languages
  local p b
  for p in "" ms/; do
    b=$(curl -s -m 20 -w '\n%{http_code}' "https://$HOS/${p}no-such-page/" || true)
    [[ "$b" == *wira-tiada*$'\n'404 ]] || { echo 0; return 0; }
  done
  echo 1
}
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

media() {  # after a good build only: copy each file named in the host file in (temp name, then rename); unset = remove it
  local m nama pemboleh asal sasaran sementara
  for m in "${MEDIA[@]}"; do
    nama="${m%%=*}"; pemboleh="${m#*=}"; asal="${!pemboleh:-}"; sasaran="$TABIR_PAPAN_KELUARAN/$nama"
    if [ -z "$asal" ]; then rm -f "$sasaran"; continue; fi
    [ -r "$asal" ] || { warn "$pemboleh is not readable: $asal"; return 1; }
    cmp -s "$asal" "$sasaran" 2>/dev/null && continue
    sementara="$TABIR_PAPAN_KELUARAN/.$nama.$$"
    install -m 0644 "$asal" "$sementara" && mv -f "$sementara" "$sasaran" || return 1
  done
}

sahkan() {  # Traefik reloads the route and the certificate may be issued on the first request: retry, do not give up at once
  local i p ok
  for i in $(seq 1 "$CUBAAN"); do
    ok=1
    for p in "${HALAMAN[@]}"; do [ "$(kod "$p")" = 200 ] || ok=0; done
    [ "$ok" = 1 ] && [ "$(contoh)" = 0 ] && [ "$(tiada)" = 1 ] && { say "public: ${HALAMAN[*]} = 200, live data (try $i)"; return 0; }
    sleep "$JEDA"
  done
  warn "public check failed: $(for p in "${HALAMAN[@]}"; do printf '/%s=%s ' "$p" "$(kod "$p")"; done) own 404 page=$(tiada)"
  return 1
}

status() {
  local s rc=0 p k
  s=$(docker inspect -f '{{.Config.Image}} {{.State.Health.Status}}' "$CTR" 2>/dev/null || echo none)
  echo "container: $CTR $s"; [[ "$s" == *" healthy" ]] || rc=1
  echo "dns      : $(dig +short "$HOS" @1.1.1.1 | head -1 | grep -c . || true) answer(s)"
  for p in "${HALAMAN[@]}"; do k=$(kod "$p"); echo "public   : /$p $k"; [ "$k" = 200 ] || rc=1; done
  [ "$(contoh)" = 0 ] || { echo "public   : sample banner shown"; rc=1; }
  [ "$(tiada)" = 1 ] || { echo "public   : a missing page does not answer 404 with our own page"; rc=1; }
  echo "built    : $(date -u -r "$TABIR_PAPAN_KELUARAN/data.json" +%FT%TZ 2>/dev/null || echo never)"
  return "$rc"
}

case "${1:-}" in
  --status) status; exit $? ;;
  --jana) jana; exit $? ;;
  --undur)
    "${DC[@]}" down -v >/dev/null 2>&1 || true
    buang_laluan "$LALUAN" || true
    say "container and route removed (pages kept in $TABIR_PAPAN_KELUARAN)"; exit 0 ;;
  "") ;;
  *) echo "usage: $0 [--status|--jana|--undur]" >&2; exit 2 ;;
esac

ruang 8 || exit 1
[ -n "$(dig +short "$HOS" @1.1.1.1)" ] || { warn "$HOS does not resolve yet: add the DNS record first (one unresolved name breaks every certificate on the router)"; exit 1; }

say "1/4 build the pages"
jana
say "2/4 container"
"${DC[@]}" up -d --remove-orphans >/dev/null
docker exec "$CTR" nginx -t -q && docker exec "$CTR" nginx -s reload
sihat "$CTR" || { warn "container unhealthy — taking it down"; "$0" --undur || true; exit 1; }
say "3/4 route"
pasang_laluan traefik.yaml.templat "$LALUAN"
say "4/4 public check"
sahkan || { warn "not reachable — undo with: $0 --undur"; exit 1; }
say "✓ live at https://$HOS/ · undo: $0 --undur"
