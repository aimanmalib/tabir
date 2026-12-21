#!/usr/bin/env bash
# Purge from the Cloudflare cache only the static files that changed since the last successful purge.
#   deploy/purge.sh <site folder> <base URL> <zone> [-- <tabir command…>]
# The tabir command defaults to `tabir`; it runs as the `deploy` agent (TABIR_AGEN=deploy).
# Fail-open: a purge that fails prints a warning, keeps the old fingerprint (so the next deploy tries again) and exits 0.
# Exit 2 only for wrong arguments. Settings: deploy/purge.conf (environment variables override it).
set -uo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
warn() { echo "⚠ purge: $*" >&2; }
say() { echo "▸ purge: $*"; }

[ $# -ge 3 ] || { echo "usage: $0 <site folder> <base URL> <zone> [-- <tabir command…>]" >&2; exit 2; }
KELUARAN="$1"; ASAS="${2%/}"; ZON="$3"; shift 3
if [ "${1:-}" = -- ]; then shift; fi
TABIR=("$@"); [ ${#TABIR[@]} -gt 0 ] || TABIR=(tabir)
[ -d "$KELUARAN" ] || { echo "no such folder: $KELUARAN" >&2; exit 2; }
[[ "$ASAS" == https://* ]] || { echo "base URL must start with https://" >&2; exit 2; }

ganti=("${TABIR_PURGE_JENIS-}" "${TABIR_PURGE_SEPANGGILAN-}" "${TABIR_PURGE_CAP-}")
# shellcheck disable=SC1091
. "$D/purge.conf"
TABIR_PURGE_JENIS="${ganti[0]:-$TABIR_PURGE_JENIS}"
TABIR_PURGE_SEPANGGILAN="${ganti[1]:-$TABIR_PURGE_SEPANGGILAN}"
TABIR_PURGE_CAP="${ganti[2]:-$TABIR_PURGE_CAP}"
[[ "$TABIR_PURGE_SEPANGGILAN" =~ ^[1-9][0-9]*$ ]] || { echo "TABIR_PURGE_SEPANGGILAN must be a whole number" >&2; exit 2; }
CAP="$KELUARAN/$TABIR_PURGE_CAP"

cap_jari() {  # "<sha256>  <path>" for every cached file type, hidden files skipped, sorted by path
  local corak=() j
  for j in $TABIR_PURGE_JENIS; do corak+=(-o -iname "*.$j"); done
  [ ${#corak[@]} -gt 0 ] || return 0
  (cd "$KELUARAN" && find . -type f ! -path '*/.*' \( "${corak[@]:1}" \) -print0 | sort -z | xargs -0 -r sha256sum) | sed 's#  \./#  #'
}

baru="$(cap_jari)"
lama="$(cat "$CAP" 2>/dev/null || true)"
# Changed = new, different, or gone (a removed file can still sit in the cache).
mapfile -t berubah < <(diff <(printf '%s\n' "$lama" | sed '/^$/d') <(printf '%s\n' "$baru" | sed '/^$/d') \
  | sed -n 's/^[<>] [0-9a-f]\{64\}  //p' | sort -u)
if [ ${#berubah[@]} -eq 0 ]; then say "no static file changed"; exit 0; fi

url=(); for f in "${berubah[@]}"; do url+=("$ASAS/$f"); done
i=0
while [ $i -lt ${#url[@]} ]; do
  kumpulan=("${url[@]:$i:$TABIR_PURGE_SEPANGGILAN}")
  if ! TABIR_AGEN=deploy "${TABIR[@]}" cf purge "$ZON" "${kumpulan[@]}"; then
    warn "purge of ${#kumpulan[@]} URL(s) failed; fingerprint kept, the next deploy tries again"
    exit 0
  fi
  i=$((i + TABIR_PURGE_SEPANGGILAN))
done
sementara="$CAP.$$"
printf '%s\n' "$baru" > "$sementara" && mv -f "$sementara" "$CAP"
say "${#url[@]} URL(s) purged"
