# 0022. The deploy purges changed static files only

- Status: accepted
- Date: 2026-12-21

## Context

The `deploy` agent and its purge grant have existed since ADR-0006, but
nothing called them: no purge token was sealed, and the deploy script never
asked. Cloudflare keeps images, icons and video in its cache, so a new
`og.png` or `reel.mp4` can stay stale for hours after a build. The pages and
`data.json` are not cached by default and the server marks them no-store, so
the hourly rebuild that only refreshes numbers needs no purge.

A purge that runs on every build would be a call that does no work. A purge
that can fail the build would let a missing token take the dashboard down.

## Decision

- `deploy/purge.sh <site folder> <base URL> <zone> [-- <tabir command>]` is a
  small module. It fingerprints (SHA-256) every file of a type Cloudflare
  caches by default (list in `deploy/purge.conf`; HTML, JSON and text are not
  in it), compares with `<site folder>/.purge-cap` from the last successful
  purge, and calls `tabir cf purge <zone> <url…>` as `TABIR_AGEN=deploy` for
  the files that are new, changed or removed, at most 30 URLs per call.
- The fingerprint is written only after every call succeeded. A failed call
  prints a warning and exits 0, so the next build tries again; nothing loops.
- `deploy.sh` runs it at the end of every good build only when
  `TABIR_PAPAN_PURGE=1` and `TABIR_PAPAN_PURGE_ZON` are set in `deploy/hos.env`.
  Without the flag there is no call. With the flag and no zone, a warning.
- The contract still decides: no sealed purge token or no purge policy for
  the zone means a refusal, logged by Terminal 3, and a warning here.

## Consequences

- An hourly build that only changes `data.json` makes no call; each purge in
  the activity log matches a file that really changed.
- The first build after the flag is turned on has no fingerprint, so it
  purges every cached file once.
- Another site in the same zone opts in by calling `deploy/purge.sh` from its
  own deploy script after a good build. Wiring other sites is not part of
  this decision.
- Undo: remove `TABIR_PAPAN_PURGE` from `deploy/hos.env`. The script targets
  the Linux host (GNU `find`, `sort -z`, bash 4).
