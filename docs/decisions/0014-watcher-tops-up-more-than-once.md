# 0014. The watcher may top its agent up more than once in a run

- Status: accepted
- Date: 2026-12-18
- Supersedes: the "once per run" part of [ADR-0010](0010-watcher-tops-up-its-agent.md)

## Context

ADR-0010 let the watcher top its own agent up once per run with `dana.isi`
and retry the refused read once. The deployed config used 4,000 credits, about
98 reads at the measured cost. After the tenant balance was raised on testnet,
every scheduled run on 2026-12-18 still failed: the agent started each run
empty, the one top-up paid for part of the pass over 85 zones, and the next
refusal ended the run with "agent out of credit". The dashboard then showed
the last watcher run as failed.

## Decision

- The watcher may top up and retry up to `pengawal.isi_maks` times in one run
  (default 3). Each top-up is `dana.isi`.
- The `dana.henti_baki` guard counts what this run already moved: a top-up
  happens only when the balance read at the start of the run, less this run's
  earlier top-ups and this one, stays at or above `dana.henti_baki`.
- A refusal right after a top-up still ends the run, as before.
- The run line records the total moved and the number of top-ups
  (`isi.jumlah`, `isi.kali`).
- The deployed config raises `dana.isi` to 10,000 credits, about 240 reads,
  enough for a DNS pass plus a settings pass over 85 zones in one top-up.

## Consequences

- A run that needs more than one top-up finishes instead of failing. Credits
  spent are real reads of real zones; the cap and the stop level bound what one
  run can move.

## Rollback

Set `pengawal.isi_maks` to 1 for the ADR-0010 behaviour, or
`pengawal.isi_sendiri` to false to stop self top-ups.
