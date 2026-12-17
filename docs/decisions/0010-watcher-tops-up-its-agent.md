# 0010. The watcher tops up its own agent, and what a read costs

- Status: accepted
- Date: 2026-12-17

## Context

The first live watcher runs on testnet (17 Dec 2026, two sealed accounts,
85 zones) stopped after a handful of reads with `HTTP 403`. The refused
body carried the node's metering error,
`InsufficientCredit (account=…, required=…, available=…)`, but the CLI only
kept snake_case contract codes from refused bodies, so the run said
"Terminal 3 refused the call" and nothing more. The watcher's agent had been
funded once at `init` and nothing topped it up.

What the runs measured (activity log and `getBalance`, same day):

- Funding the agent with 200 credits paid for 5 `cf-baca` reads before the
  next refusal, so a read costs about 40 credits (between 33 and 50). A
  second top-up of 4,000 credits paid for 98 reads: about 41 credits a read.
- Every refusal reported `required=10000` credits, also when 200 credits
  were enough for five more reads. The figure is not the price of one call.
- A read made in the same second as the transfer still saw `available=0`.
  A few seconds later the same agent could read.
- About 14 reads went through in 30 seconds before `HTTP 429`
  (`fuel_per_minute`), with 1.5 s between calls.

## Decision

- A refused body that matches the metering error becomes a `KreditRalat`
  with the needed and available amounts in whole credits. The account id in
  the message is not kept.
- With `pengawal.isi_sendiri` on (the default), when the watcher's agent runs
  out of credit mid-run, the watcher tops it up from the tenant once per run
  with `dana.isi`, waits `pengawal.isi_tunggu_ms`, and tries the refused call
  once more. It only does so when the tenant balance read at the start of the
  run stays at or above `dana.henti_baki` after the transfer. A second
  refusal fails the run, as before. The run line records the top-up (`isi`).
- When a run ends out of credit without having topped up, the state keeps the
  tenant balance at that moment (`kredit_ejen`). Later runs are skipped with
  `sebab: "kredit_ejen"` and no contract call until the tenant balance is
  higher, with one `warn` a day. A run that finishes clears it.
- `dana.isi` should cover a full run: zones plus one zone-list read per
  account, times the cost of a read. The deployed config uses 4,000.
  `pengawal.jeda_ms` stays under the per-minute limit; the deployed config
  uses 5,000.

## Consequences

- A full DNS pass over 85 zones is about 87 reads, roughly 3,500 credits. An
  hourly schedule needs about 84,000 credits a day, more on the 6-hourly
  settings pass. The tenant balance on the day (about 16,300) covers one
  pass above the stop level, so the watcher runs as far as the credit goes
  and then stops without failing calls. A credit top-up resumes it with no
  restart.
- Credits spent are real reads of real zones. Nothing runs to raise a count.

## Rollback

Set `pengawal.isi_sendiri` to false to stop the self top-up; `tabir dana
--agen <name>` still tops an agent up by hand. Removing the pause means
deleting the `kredit_ejen` check in `pengawal/src/jalan.ts`.
