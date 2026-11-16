# 0003. Posture watcher: baseline, diff and alert rules

- Status: accepted
- Date: 2026-11-16

## Context

The owner's rules for Cloudflare are short: a handful of names must stay
grey (not proxied), everything else may be orange, and one account has a
minimum TLS version. Nothing checked them continuously. The watcher reads
every zone through the `tabir-cf` contract as the `pengawal` agent and
compares it with what it saw last time.

## Decision

- `pengawal/jalan.js` is the cron entry. One run lists zones per account,
  reads every DNS page, normalises each record to name, type, content,
  proxied and TTL, and compares it with `asas/<zone id>.json` in the state
  folder. Records are matched by Cloudflare record id; a record without an
  id falls back to name, type and content.
- The first run for a zone writes its baseline and raises nothing. After
  that, each added, removed, changed or proxied-flipped record becomes one
  line in `sejarah.jsonl` and is handed to the `siasat` launcher. The
  baseline moves only after every change is recorded and handed on.
- A must-be-grey name that becomes proxied raises a `critical` alert at
  once, before triage. A grey name that stays grey, or an orange name not
  on the list, raises nothing.
- Minimum TLS is read on a slower schedule (`jadual.tetapan_jam`). Only
  accounts listed in `tls_min` alert, once per new low value; the others
  are recorded for the report.
- A Terminal 3 or Cloudflare error marks the run `gagal` with its reason
  and stops it. There is no retry. After `pengawal.gagal_berturut` failed
  runs in a row, one `warn` per day says reads are down since the first
  failure and that other operations are unaffected.
- Calls are spaced by `pengawal.jeda_ms` so a full run stays well under
  the per-minute fuel limit. A run that is not due (`jadual.dns_minit`,
  `jadual.tetapan_jam`, with `jadual.toleransi_minit` for cron jitter)
  makes no call at all.
- Alerts go through one configured command (`notify.arahan "<message>"
  <level>`, with `NOTIFY_KOD_KELUAR=1`). With none configured they go to
  stderr.
- The policy (`dasar.json`: `mesti_kelabu`, `tls_min`, `abai`) lives only
  in the owner's config folder. The real grey list is copied from the
  owner's written operations rules. The repo carries an example with
  `*.example.test` names, so no real zone name is ever committed.
- Until the `siasat` agent lands, its launcher appends each change to
  `siasat/barisan.jsonl` in the state folder.

## Consequences

- Deleting a baseline file re-baselines that zone silently on the next
  run. That is the way to accept a large planned change.
- A record that is deleted and re-created shows up as one removal and one
  addition, because its Cloudflare id changes.
- To undo: remove the cron line. The watcher holds no token and writes
  nothing to Cloudflare.
