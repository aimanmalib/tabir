# 0008. The watcher stops before the credit runs out

- Status: accepted
- Date: 2026-12-17

## Context

Every `cf-baca` call is billed to the calling agent, and the agents are
funded from the tenant's own balance. A watcher that reads every zone every
hour can spend that balance down without anyone noticing, and Terminal 3
refuses work once the balance is too low. The config can also list accounts
whose read token has not been sealed yet. Before this change each of those
failed on every run with a contract error.

The SDK gives the tenant a read of its own credit row:
`T3nClient.getBalance()` (`token.get-balance`), in base units. An agent's
balance still cannot be read by anyone else (ADR-0006).

## Decision

- Each watcher run that is due checks, in this order and before any contract
  call:
  1. Which configured accounts have a sealed read token. The names come
     from the seal hash file (`rahsia.cincangan_fail`, key
     `<awalan_baca><account>`). Unsealed accounts are skipped with no
     Terminal 3 call and named once in an `info` alert. The alert repeats
     only when the list changes. With no sealed account at all the run is
     recorded as `dilangkau` with `sebab: "meterai"`, and the tenant
     balance is not read.
  2. The tenant balance, read once with `getBalance()` and converted to whole
     credits. Below `dana.henti_baki` the run is recorded as `dilangkau`
     with `sebab: "baki"` and makes no `cf-baca` call. Below
     `dana.amaran_baki` it runs and warns. Each level warns at most once per
     UTC day. A threshold of 0 turns that check off.
- A balance that cannot be read does not stop the run. The error goes to
  stderr, and a run without credit fails on its own calls.
- The balance read at the start is stored on the run line (`baki`) in
  `larian.jsonl`.
- `ambang`/`isi` for topping up agents are unchanged and still set in config.

## Consequences

- A due run costs one extra tenant read. It is not a contract call and is
  not counted as agent activity.
- Skipped runs do not move the schedule marks, so the next cron tick checks
  again. When credit is added, the watcher resumes without a restart.
- The offline demo writes placeholder seal entries for its mock accounts.

## Rollback

Set `dana.henti_baki` and `dana.amaran_baki` to 0 to turn the balance guard
off. Removing the seal check means restoring `k.akaun` in the zone loop of
`pengawal/src/jalan.ts`.
