# 0029. Checks go on beside a watcher run, one a minute

- Status: accepted
- Date: 2026-12-23
- Supersedes: "The watcher goes first" in ADR-0024. The rest of ADR-0024 stands.

## Context

ADR-0024 refused every public check while the watcher ran, usually 8 to 17
minutes of each hour. A visitor who came in that time saw a refusal as their
first answer.

The tenant can make about 14 reads a minute before Terminal 3 answers
HTTP 429. The watcher makes about 10.4 and one check costs about 2.5 more, so
one check a minute fits beside a run. The margin is about one read, so either
side can still meet the limit.

## Decision

- While the watcher's mark is there, and in the minutes just before a run,
  public checks start at least `semak.laluan.jeda_ms` apart (60 seconds). A
  visitor who would wait longer than `semak.had.masa_ms` is told how long.
- The watcher waits `pengawal.had_tunggu_ms` (60 seconds) after an HTTP 429
  and makes that read once more. A second refusal of the same read fails the
  run, as before. It waits at most `pengawal.had_maks` times in one run, and
  the run log records how many (`had_minit`).
- A check that Terminal 3 refuses with HTTP 429 is taken off the visitor's
  hourly count and the day's count. No other check is sent for a minute, so
  trying again at once cannot use up the watcher's share.
- The watcher's own rate does not change, and reads for watched domains
  (ADR-0026) still wait until a run is over.

## Consequences

- A run that meets the limit takes up to three minutes longer.
- A check already waiting when a run begins may be refused after all, when
  its wait becomes too long.

## Rollback

Set `semak.laluan.jeda_ms` to 0 and deploy the service again: checks are then
refused during a run, as in ADR-0024. The watcher's second attempt can stay,
or be switched off with `pengawal.had_maks` 0.
