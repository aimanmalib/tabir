# 0020. Outside operators join the org for credits only

- Status: accepted
- Date: 2026-12-21

## Context

ADR-0016 found that a member of our organisation cannot seal a Cloudflare
token we, the tenant, cannot read. So outside users run their own install
with their own tenant. That still leaves one barrier: every Terminal 3 call
costs credits. A new tenant receives 20,000 free sandbox credits from the
[Agent Developer Kit page](https://terminal3.io/products/agent-developer-kit),
about 490 reads at the 41 credits one read cost on 17 December, which a
watcher over many zones spends in hours.

The pinned SDK can move credits to someone else's DID, but only to a member:
`fundAgent(did, amount, { fromOrg })` reaches a DID that belongs to `fromOrg`,
and `addOrganisationMember(org, did)` makes it one. Membership by itself gives
the member no grant on our contract and no access to our secrets map.

## Decision

- `tabir operator tambah <did> --permintaan <link>` adds the DID to our
  organisation and then funds it once from the organisation's balance. The
  membership is there only so the transfer is allowed. We grant the member
  nothing and never store, seal or read their token.
- A written request is required (`--permintaan`, a link or message
  reference), so nobody is added or funded without having asked. The command
  refuses our own tenant, organisation and agent DIDs, a DID already
  recorded, more than `operator.had_kredit` credits, more than
  `operator.had_bilangan` operators, and a transfer that would take the
  tenant below `dana.henti_baki`.
- The amount, the limits and the ledger note come from the config
  (`operator.*`): 250,000 credits each, at most 500,000 to one operator and 20
  operators, raised on 2026-12-22 from 2,000, 5,000 and 5 because 2,000 is a
  tenth of what Terminal 3 gives every new tenant free. The note is a fixed label, because it shows on both
  parties' ledgers.
- `<state>/operator.jsonl` is append-only and holds DID, time, credits,
  request and ledger sequence number. It never holds a token or key.
- The dashboard shows a line for operators only once there is at least one:
  their count and shortened DIDs. Their calls are shown only when our
  activity log has rows for them; otherwise the line says they are not
  recorded. There is no estimate.
- `/run/` and `/ms/run/` send a new operator to that free claim first
  (`operator.tuntut`), offer the public domain check as a trial with nothing
  to install, give the planned day the source opens (`papan.repo_dibuka`), and explain how to run Tabir in your own tenant and how
  to ask. The GitHub issue form (`.github/ISSUE_TEMPLATE/operator.yml`) is
  linked only when the repository answers without a token.

## Consequences

- ADR-0016 still holds: there is no member seat that reads Cloudflare for
  someone else. This decision only adds a way to send starting credits.
- Funding happens on the host from the CLI with the tenant key. No public
  endpoint holds the organisation key.
- To undo one: `removeOrganisationMember(org, did)` in the SDK and a line in
  the record. Credits already sent are not taken back.
