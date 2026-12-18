---
name: tabir
description: Read Cloudflare zones, DNS records and settings through the tabir CLI, which calls a Terminal 3 contract that holds the token. Use when an agent needs Cloudflare data. The agent never sees, asks for or reads a Cloudflare token.
---

# tabir: Cloudflare data without a token

`tabir` reads Cloudflare through the `tabir-cf` contract on Terminal 3. The
Cloudflare token lives sealed inside the contract's secret store. You never
hold it, and you do not need it.

## Use

Run `tabir cf …` with the agent you were given (`--agen <name>`, or the
`TABIR_AGEN` already set in your environment). Add `--json` when you will
read the output yourself. Run each `tabir` command on its own: a session
that only allows `tabir cf …` denies a pipe, `&&` or a second program.

- `tabir cf zon --json`: zones in every configured account.
- `tabir cf dns <zone id> --json`: every DNS record of one zone.
- `tabir cf tetapan <zone id> --json`: zone settings (minimum TLS and so on).

Each call is logged by Terminal 3 under your agent's identity. Make a call
only when the task needs that data. Do not repeat a call to see if the
answer changes.

## Never

- Never ask for, print, search for or read a Cloudflare token or a key file.
  If a task seems to need one, stop and say so.
- Never try to change DNS, settings or firewall rules. The contract has no
  write path except purging listed URLs for the `deploy` agent.

## Errors

- `egress_denied` or another grant error means your agent is not allowed to
  make that call. Treat it as "not permitted", not as a bug, and do not
  retry with a different agent.
- A failed read is reported as failed. Do not loop on it.
- "Purge is built but not turned on" means no purge token is sealed for that
  account yet. Only the owner can seal one. Report it and stop.
