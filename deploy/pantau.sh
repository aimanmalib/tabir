#!/bin/sh
# Cron entry of the domain watch (ADR-0026), once a minute: deploy/pantau.sh <node>. Starts Node only when there is
# something to do: a visitor pressed Stop, the Telegram bot may have messages (ADR-0032), a request arrived after the last run began, or the next read is due.
# Folders: TABIR_STATE_DIR, else the default state folder. Set it when the config moves `state`.
set -eu
node=${1:?usage: deploy/pantau.sh <node>}
state=${TABIR_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/tabir}
awam=$state/semak/pantau
bila=$state/pantau/seterusnya

ada() { [ -d "$1" ] && [ -n "$(find "$@" -mindepth 1 -maxdepth 1 ! -name '.*' -print 2>/dev/null | head -n 1)" ]; }

perlu() {
  ada "$awam/henti" && return 0
  [ -f "$state/pantau/telegram-tanya" ] && return 0
  # Nothing has run yet: only a request can start it.
  [ -f "$bila" ] || { ada "$awam/permintaan"; return; }
  # No register and no newer request means nobody asked, whatever the time says.
  [ -n "$(find "$awam/permintaan" -mindepth 1 -maxdepth 1 ! -name '.*' -newer "$bila" -print 2>/dev/null | head -n 1)" ] && return 0
  ada "$awam/permintaan" && [ "$(date +%s)" -ge "$(cat "$bila")" ]
}

perlu || exit 0
exec "$node" "$(dirname "$0")/../cli/bin/tabir.mjs" pantau tik
