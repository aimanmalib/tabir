# 0006. Organisation agents call the contract through invoke()

- Status: accepted
- Date: 2026-11-25

## Context

The first design gave each agent its own signing key and its own session.
Terminal 3 testnet works differently. An agent that an organisation creates
gets an opaque API key, shown once, and calls contracts with the stateless
`invoke()`. It never opens a session. Only an organisation admin can create
an agent or move credit to it, and a new organisation starts with a zero
balance.

## Decision

- `tabir init --t3` sets Terminal 3 up from the tenant key and is safe to run
  again. It reads the tenant DID back from the session, reuses an
  organisation the tenant already administers (or creates one), registers
  the contract version from the config, creates the `secrets` and `dasar`
  maps readable only by that contract id, creates the four agents and funds
  each one from the tenant's own balance. What it set up (DIDs, contract id,
  no keys) goes to `t3.json` in the config folder.
- Each agent's API key is written once to `agen/<name>.json`, mode 0600, and
  is read only at call time.
- The tenant is the member the agents act for: calls send
  `pii_did = tenant DID`, and the tenant writes one grant row per agent and
  function with `updateMemberDelegation`, `allowed_hosts` =
  `api.cloudflare.com`. The purge row for `deploy` is added only once a
  purge token is sealed. Grants expire after 90 days by default, so running
  `tabir init --t3` again renews them.
- `invoke()` throws a fixed message for any non-2xx answer and drops the
  body, which also drops the contract's own error. The CLI passes `invoke()`
  a `fetch` that reads only a refused body, cuts the API key out of it, and
  keeps a snake_case contract code (`account_not_sealed`) when one is there.
  Anything else stays the generic Terminal 3 error.
- Terminal 3 has no call that reads another DID's balance. `tabir dana`
  without `--agen` says so; `tabir dana --agen <name>` tops one agent up.

## Consequences

- A lost agent key cannot be recovered: delete the key file and run
  `tabir init --t3` to create a new agent, then remove the old one.
- Re-registering the contract needs a higher `kontrak.versi`; the maps are
  pointed at the new contract id on the same run.
- Agent balances are tracked by what was funded, not read back. A call that
  runs out of credit fails and the next run reports it.
- Live checks sit in `ujian/integrasi/` and run only with
  `TABIR_INTEGRASI=1` and a tenant key, so CI never spends credits.
