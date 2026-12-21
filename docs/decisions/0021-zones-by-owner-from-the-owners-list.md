# 0021. Zones by owner come from the owner's own list

- Status: accepted
- Date: 2026-12-21

## Context

The dashboard says how many zones the watcher reads, but not whose they are.
A judge cannot tell whether 85 zones are one person's side projects or
businesses that rely on the watcher. Nothing in the watcher's state says so:
Cloudflare has no "client" field, and guessing from zone names would put names
on a public page and turn a guess into a number.

## Decision

- An optional config key, `papan.pemilikan`, holds the owner's own list:
  `{ "sumber": "<file and field it came from>", "zon": { "<zone id>": "sendiri" | "klien" } }`.
  Keys must be Cloudflare zone ids (32 hex characters); a zone name is refused,
  so no name sits in the config. `sumber` records where the list came from and
  is never published.
- The zones counted are the ones the watcher read in its last complete DNS
  run: baselines (`asas/<id>.json`) stamped with `pengawal.json` `dns_terakhir`.
  Only the id is read from them.
- `data.json` gets `pemilikan: { sendiri, klien, tidak_dikelas }`, counts only.
  A zone the watcher read that the list does not name counts as
  `tidak_dikelas` and the page says so; it is never dropped.
- The page shows "Zones by owner: N own projects · M client businesses" (and
  the Malay line with the same keys) under "Zones watched" only when the list
  is present and valid: right shape, and every id in it is a zone the watcher
  read. Otherwise there is no line, `pemilikan` is null, and the generator
  prints why on stderr (bad shape, ids not read, no complete run yet).

## Consequences

- No list = no line, exactly as before. Removing the key undoes it.
- A zone that leaves Cloudflare makes the list name an id the watcher no
  longer reads: the line disappears until the list is updated. Stale numbers
  are worse than none.
- The existing leak check still runs over every page and `data.json`.
