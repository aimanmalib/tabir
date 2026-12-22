# 0026. Watching a domain for someone else has its own agent

- Status: accepted
- Date: 2026-12-22

## Context

The public check (ADR-0023) answers once. Someone who wants to know when
their DNS changes has to come back and compare. We can read the domain for
them every hour, with no account and no Cloudflare token.

One agent could read for everybody. Then the activity log would show one busy
agent, and stopping one person's watch would be a matter of trusting our own
bookkeeping. An agent for each request has its own DID, its own credits and
its own rows in the log.

What was measured on testnet on 22 December 2026, with one agent and one call:

- An organisation's agent can call a tenant contract for itself, without
  `pii_did` and without a grant from the tenant.
- Reaching the DNS host then needs permission for that agent. It cannot write
  that itself: its API key was refused on `tee:authorisations` and `tee:user`
  (HTTP 400, "invoke is restricted to z: (tenant) contracts" and a few named
  others).
- An organisation admin can write it, with `setAgentEgress` for one agent, one
  contract, one function and one host. The next call asked 7 DNS questions
  and got every answer.

Grants from the tenant would not have been enough: Terminal 3 allows ten
grantees and Tabir uses five.

## Decision

- Each request to watch a domain gets an agent, 20,000 credits and the one
  permission above (`pantau.laluan` `A`). No agent is made without a request.
- Route `B` stays in the code in case the organisation's permission stops
  working. The first `geran_maks` requests get a tenant grant, and the public
  check's agent reads for the rest. Those reads are recorded by time on the
  host, and the dashboard takes one log row out of the visitors' count for
  each.
- `tabir pantau tik` runs once a minute and does one thing: it sets up one
  request or reads one domain that is due. `deploy/pantau.sh` starts Node only
  when there is work.
- It makes no call while the watcher runs or in the minutes just before, as
  the public check does (ADR-0024).
- Limits are in the config under `pantau`: 40 domains at once, one read an
  hour, 30 days, five refills. A transfer never takes the tenant below the
  balance the watcher stops at.
- The request file is the only place that holds the domain. The public service
  writes it into the folder it already has, and the host treats it as outside
  data: the id, size, file type, name and labels are checked again before
  every use, and links are not followed.
- The page key is not stored. Files are named by its SHA-256.
- A stop is handled before anything else and needs no Terminal 3 call. It
  removes the domain, the result and the agent's key. The host keeps the DID
  and the number of reads.
- The agents' keys and the organisation's key are never mounted in the public
  container.
- `data.json` gets `pantau`: requests, active, agents, reads and credits for
  other people, and separately how many requests were our own tests. No
  domain and no DID. The agents are not added to the list of five, but their
  calls stay in the total compared with Terminal 3's own count.

## Consequences

- A stopped agent still exists on Terminal 3, without a key here, and the
  credits left on it are not returned.
- Terminal 3 refuses a call when the agent has under 10,000 credits, so the
  last 10,000 are never spent. At the measured 101 credits a read, 30 days
  cost about 72,700; one transfer and five refills leave 110,000 to use.
- Forty people for 30 days would cost about 2.9 million credits.
- With 40 domains the hour is full: 40 minutes of it are used, one read each.
- Refused calls by these agents are not in the dashboard's count of denied
  calls, which covers the five.

## Rollback

Create the file named by `pantau.henti_fail`, or set `pantau.aktif` to false:
nothing new is set up or read, and stops still work. Then remove the cron
line. The public check and the watcher do not depend on it.
