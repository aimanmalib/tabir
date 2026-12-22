# 0024. The public check service keeps counts, not names

- Status: accepted
- Date: 2026-12-22

## Context

A browser cannot call the `tabir-semak` contract (ADR-0023) itself: the call
needs the agent's key. Something has to hold that key, take a name from a
visitor and pass the answer back. It is the first part of Tabir that strangers
can send requests to, and it spends credits on their behalf.

It also shares a limit with the watcher. Terminal 3 documents its per-minute
limits as limits of the tenant, a check costs about 2.5 watcher reads, and a
watcher run that meets HTTP 429 fails.

## Decision

- `semak/` is a small Node service with no framework, in a container of its
  own. It holds one key, the `awam` agent's, and that agent has one grant. The
  tenant key and the rest of the config folder are not mounted.
- One address, `POST /check/api`, with the name in a JSON body. A name in a
  URL would end up in proxy logs. Bad names are refused with 400 before
  Terminal 3 is called, by the same rules the contract has.
- Limits, all in the config under `semak.had`: one check at a time, a pause
  between checks, a number per visitor an hour and a number for everybody a
  day. The daily count is written to disk before the call. If it cannot be
  written, no call is made.
- A visitor who would wait longer than `masa_ms` is told so at once. One who
  leaves the queue is dropped from it, and nothing is spent.
- The watcher goes first. It leaves a file while it runs, and checks are
  refused with a plain sentence until the file is gone. The minutes just
  before a run are kept clear too (`semak.laluan.minit`), because the limit
  looks back over the last minute. If the watcher cannot write the file, it
  runs anyway.
- The domain is not logged, stored or repeated in an error. A log line has
  the time, the result code, visitor or test, and the duration.
- Visitors are counted per UTC day by a salted hash of the address (the /64
  for IPv6). The salt and the hashes are replaced when the day changes. The
  dashboard reads a separate file with one number a day.
- The visitor header from Cloudflare is believed only when the hop before our
  own proxy is a Cloudflare address. Otherwise anyone could write a new
  address into it and pass the hourly limit.
- Our own tests send a token kept in the state folder and are logged as
  `ujian`. A request field cannot do that, and a wrong token is refused rather
  than counted as a visitor. For a test from another network the token stays
  where it is: `semak/tanda.js` signs a mark for one domain that lasts
  `semak.servis.ujian_ms`. Whoever sees that mark can have checks of that one
  domain counted as tests for those minutes, and nothing else.

## Consequences

- During a watcher run, usually 8 to 17 minutes of each hour, visitors are
  asked to come back.
- While the day lasts, someone with the state folder could test an address
  against the hashes. After it, only the number is left.
- The hourly limit is kept in memory, so a restart clears it. The daily limit
  survives a restart.
- Cloudflare's address ranges are copied into the config with the date. An
  outdated list would make visitors behind a new range share one limit; it
  would not let anyone past it.

## Rollback

Create the file named by `semak.henti_fail` and no further check is made. To
remove the service, take down its container and route: the dashboard and the
watcher do not depend on it.
