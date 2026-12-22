#!/usr/bin/env bash
# Publish the public domain check: build semak/ from the committed code, scan it, run it, route /check/api, /check/mcp and /check/watch/api to it.
#   deploy/semak.sh             build → scan → container → route → check the public address
#   deploy/semak.sh --status    exit 0 only when the container is healthy and the public address refuses what it should
#   deploy/semak.sh --undur     take it down: remove the route and the container (the counts stay)
# No check is made here: the probes are refused, or only list the tool, before Terminal 3 is called.
# The page shows its form only while `semak.aktif` is true in tabir.json; turn that on after this script passes.
# To stop checks without a deploy, create the file HENTI in TABIR_SEMAK_STATE. Host values: deploy/hos.env.
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$D/.." && pwd)"
CTR=tabir-semak
LALUAN=tabir-semak.yaml
CUBAAN="${TABIR_PAPAN_CUBAAN:-12}"
JEDA="${TABIR_PAPAN_JEDA:-10}"

# shellcheck source=deploy/bersama.sh
. "$D/bersama.sh"
muat_hos TABIR_PAPAN_HOS TABIR_PAPAN_RANGKAIAN TABIR_PAPAN_PROKSI TABIR_PAPAN_PROKSI_FOLDER TABIR_PAPAN_NODE \
  TABIR_SEMAK_KONFIG TABIR_SEMAK_STATE TABIR_SEMAK_BINA TABIR_SEMAK_IMBAS
API="https://$TABIR_PAPAN_HOS/check/api"

MCP="https://$TABIR_PAPAN_HOS/check/mcp"
PANTAU="https://$TABIR_PAPAN_HOS/check/watch/api"

kod() { curl -s -o /dev/null -m 20 -w '%{http_code}' "$@" "$API" || true; }
kod_get() { kod; }
kod_nama() { kod -H 'Content-Type: application/json' --data '{"domain":"localhost"}'; }
alat_mcp() {  # tools the MCP server lists: 1 when it works
  curl -s -m 20 -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
    --data '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' "$MCP" | { grep -o '"name":"check_domain"' || true; } | wc -l | tr -d ' '
}

kunci_pantau() {  # a made-up page key: 1 when the service itself says there is no such watch
  curl -s -m 20 -H 'Content-Type: application/json' --data '{"tindakan":"baca","kunci":"00000000000000000000000000000000"}' "$PANTAU" \
    | { grep -o '"kod":"pantau_tiada"' || true; } | wc -l | tr -d ' '
}

naik() { TABIR_SEMAK_IMEJ="$1" docker compose -p "$CTR" --project-directory "$D" -f "$D/compose-semak.yaml" up -d --force-recreate >/dev/null; }

konfig() {  # the owner's `semak` settings and the watch's limits only; the rest of tabir.json stays outside the container
  install -d -m 700 "$TABIR_SEMAK_STATE"
  "$TABIR_PAPAN_NODE" -e '
    const { existsSync, readFileSync, renameSync, writeFileSync } = require("node:fs");
    const [dari, ke] = process.argv.slice(1);
    const { semak = {}, pantau = {} } = existsSync(dari) ? JSON.parse(readFileSync(dari, "utf8")) : {};
    // Folders of the watch are left out: a path on this host means nothing inside.
    const had = Object.fromEntries(["aktif", "siling_domain", "had_ip_sehari"].filter((n) => n in pantau).map((n) => [n, pantau[n]]));
    writeFileSync(ke + ".baharu", JSON.stringify({ semak, pantau: had }, null, 2) + "\n", { mode: 0o600 });
    renameSync(ke + ".baharu", ke);
  ' "$TABIR_SEMAK_KONFIG/tabir.json" "$TABIR_SEMAK_STATE/konfig.json"
}

bina() (  # from the commit, not the working folder, so the tag says exactly what runs
  t="$(mktemp -d)"
  trap 'rm -rf "$t"' EXIT
  git -C "$REPO" archive HEAD | tar -x -C "$t"
  cd "$t"
  read -ra arahan <<<"$TABIR_SEMAK_BINA"
  "${arahan[@]}" -f semak/Dockerfile -t "$1" .
)

sahkan() {  # Traefik reloads the route on its own time: retry, do not give up at once
  local i g n a w
  for i in $(seq 1 "$CUBAAN"); do
    g=$(kod_get); n=$(kod_nama); a=$(alat_mcp); w=$(kunci_pantau)
    [ "$g" = 405 ] && [ "$n" = 400 ] && [ "$a" = 1 ] && [ "$w" = 1 ] && { say "public: GET 405, bad name 400, MCP lists 1 tool, unknown watch refused (try $i)"; return 0; }
    sleep "$JEDA"
  done
  warn "public check failed: GET $g (want 405), bad name $n (want 400), MCP tools $a (want 1), watch refusals $w (want 1)"; return 1
}

status() {
  local s rc=0 g n a w
  s=$(docker inspect -f '{{.Config.Image}} {{.State.Health.Status}}' "$CTR" 2>/dev/null || echo none)
  echo "container: $CTR $s"; [[ "$s" == *" healthy" ]] || rc=1
  g=$(kod_get); n=$(kod_nama); a=$(alat_mcp); w=$(kunci_pantau)
  echo "public   : GET $g (want 405), bad name $n (want 400), MCP tools $a (want 1), watch refusals $w (want 1)"
  [ "$g" = 405 ] && [ "$n" = 400 ] && [ "$a" = 1 ] && [ "$w" = 1 ] || rc=1
  if [ -e "$TABIR_SEMAK_STATE/HENTI" ]; then echo "stopped  : HENTI is present, no check is made"; fi
  return "$rc"
}

undur() {
  buang_laluan "$LALUAN" || true
  docker rm -f "$CTR" >/dev/null 2>&1 || true
  say "route and container removed (counts kept in $TABIR_SEMAK_STATE)"
}

case "${1:-}" in
  --status) status; exit $? ;;
  --undur) undur; exit 0 ;;
  "") ;;
  *) echo "usage: $0 [--status|--undur]" >&2; exit 2 ;;
esac

ruang 8 || exit 1
IMEJ="tabir-semak:$(git -C "$REPO" rev-parse --short=12 HEAD)"
LAMA=$(docker inspect -f '{{.Config.Image}}' "$CTR" 2>/dev/null || true)

say "1/5 build $IMEJ"
bina "$IMEJ"
say "2/5 scan"
read -ra imbas <<<"$TABIR_SEMAK_IMBAS"
"${imbas[@]}" "$IMEJ" || { warn "the scan refused $IMEJ; nothing was changed"; exit 1; }
say "3/5 container"
konfig
if ! { naik "$IMEJ" && sihat "$CTR"; }; then
  if [ -n "$LAMA" ] && naik "$LAMA" && sihat "$CTR"; then warn "back on $LAMA"; else undur; fi
  exit 1
fi
say "4/5 route"
pasang_laluan traefik-semak.yaml.templat "$LALUAN"
say "5/5 public check"
sahkan || { warn "not reachable — undo with: $0 --undur"; exit 1; }
say "✓ live at $API · undo: $0 --undur"
