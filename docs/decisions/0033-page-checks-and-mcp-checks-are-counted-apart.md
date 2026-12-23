# 0033. Page checks and MCP checks are counted apart

- Status: accepted
- Date: 2026-12-23

## Context

The dashboard said "5 checks by 4 visitors". Those checks began soon after the
MCP address was listed in a public registry, and we cannot tell which of them
people made on the page and which an agent made over MCP. A hashed address is
not a person either, so the number of visitors claimed more than we know.

The contract's label has two values, outside and our own test. A new value
needs a new contract version, and the agent's grant is tied to the version.

## Decision

- The service counts each check by its door, page or MCP. It keeps a file with
  counts per day, `semak.saluran_fail`, and our own tests in their own columns.
  The file holds no address, no hash and no domain.
- A check is counted when Terminal 3 has run it, on the day it was sent, also
  when its visitor had stopped waiting. That is what the log counts too.
- The log still decides how many checks there were. The dashboard splits a
  day's checks by the file and never past that day's total in the log.
- `data.json` `semak` gets `web`, `mcp` and `sebelum`. They add up to
  `semakan`. `sebelum` holds the checks from before the two were counted
  apart, and the page names their dates.
- The pages and the README no longer give a number of visitors.
  `semak.pelawat` stays in `data.json`.

This replaces the visitor count of ADR-0024 on the pages. The limits per
visitor stay as they were.

## Consequences

- "From this page" means the page's own address, which any program can also
  call. It says which door was used, not who used it.
- If the service stops between a call and its count, that check joins
  `sebelum`, and the last date there moves with it.

## Rollback

`git revert`, then deploy the service and build the pages. The file is then
unused.
