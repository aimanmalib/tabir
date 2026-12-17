# 0009. A sealed account joins the watcher without a config edit

- Status: accepted
- Date: 2026-12-17

## Context

The watcher reads the accounts listed in `akaun` in the config. Each account
needs a read token sealed with `tabir rahsia meterai <label>`. Sealing happens
by hand, one account at a time, and the person sealing a token is not always
the person who edits the config. Before this change a newly sealed account
stayed unwatched until someone also added its label to `akaun`, so a sealed
token could sit unused with nothing saying so.

## Decision

With `pengawal.akaun_dari_meterai` on (the default), the watcher also reads
every account whose read token appears in the seal hash file
(`rahsia.cincangan_fail`) under the read prefix (`rahsia.awalan_baca`), even
when its label is not in `akaun`. Listed accounts keep their config order and
come first; the extra labels follow in sorted order. Names under the purge
prefix (`rahsia.awalan_purge`) are never read as accounts, so a sealed purge
token does not start a read of an account called `purge_<label>`.

The hash file holds secret names and hashes only, never a token, so reading
the names adds no exposure. A listed account without a sealed token is still
skipped with no Terminal 3 call and named once (ADR-0008).

## Consequences

- Sealing a token is the only step needed to put an account under watch.
- An account sealed for another use (for example a one-off `tabir cf` read)
  is watched too, and its calls are billed to the watcher agent. Turn this
  off with `"pengawal": { "akaun_dari_meterai": false }` to watch only the
  listed accounts.
- Per-account settings such as `tls_min` in `dasar.json` still key on the
  label, so a new account has no TLS floor until one is written.
