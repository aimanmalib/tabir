# 0019. `tabir log` and `tabir guna` read every page of the window

- Status: accepted
- Date: 2026-12-21

## Context

`tabir log` and `tabir guna` stopped after 500 rows (`log.had`). The watcher
makes about 2,400 calls a day, so `tabir guna --hari 5` showed only the newest
few hours and gave a count for older days far below the dashboard's, with no
sign that anything was missing. The dashboard already walked every page with
the same cursor helper; the CLI simply passed a small row cap.

## Decision

- Both commands walk the activity log until the cursor ends, with no row cap.
  The only limit is a page cap, `log.had_halaman` in `tabir.json` (default
  200 pages), because each page is one request and a misbehaving node must
  not hold the command forever.
- The cursor helper and `T3Klien.log` return `{ entri, terpotong }`.
  `terpotong` is true when a row cap, the page cap or a cursor that stopped
  moving ended the walk with rows still in the window. The dashboard uses the
  same flag instead of guessing from "rows read = cap".
- When the window is cut short, the command still prints what it read, writes
  a translated "Truncated" warning to stderr and exits with code 3, in table
  and `--json` mode alike.
- The `--json` output stays a plain array. Scripts that already parse it
  (the demo film scene builder, the agent skill) keep working; they learn
  about truncation from the exit code and stderr, not from a new field.

## Consequences

- `tabir guna` agrees with the dashboard for any window inside the page cap.
- A wider window costs more log requests. Each one reads the tenant's own log
  with the tenant key; none of them is a contract call made by an agent.
- Rollback: set `log.had_halaman` lower, or revert this change; no data moves.
