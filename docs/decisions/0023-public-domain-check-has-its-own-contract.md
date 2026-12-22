# 0023. The public domain check has its own contract and agent

- Status: accepted
- Date: 2026-12-22

## Context

Trying Tabir takes a Terminal 3 tenant and a Cloudflare token, so a visitor
to the dashboard can look but not use anything. The first plan left out any
hosted service for other people, because that meant other tenants, sign-ups
and other people's tokens (ADR-0016). A check of public DNS needs none of the
three: a visitor types one domain name and reads the answer.

The existing contract cannot serve this. `tabir-cf` imports the key-value
store that holds the sealed Cloudflare tokens, and its agents are granted
`api.cloudflare.com`.

What was measured on testnet on 22 December 2026:

- `cloudflare-dns.com` is reachable from a contract when the caller's grant
  lists it. One call made 9 DNS questions in 0.7 seconds.
- That call cost 100.5 credits, read from the tenant balance before and after
  a call the tenant made itself under a short-lived grant, since removed.
- Terminal 3 documents its per-minute limits (HTTP 429) as
  [limits of the tenant](https://docs.terminal3.io/developers/adk/tips/common-errors.md).
  We did not test this with calls. It means the check and the watcher share
  one allowance.

## Decision

- A second contract, `tabir-semak`, with one function, `semak-domain`. It
  imports logging and HTTP only. It has no storage import, so it cannot read
  a sealed token, and the test gate fails if that import ever appears. It
  shares no code with `tabir-cf`.
- It asks one fixed host for A, AAAA, MX, TXT, `DMARC`, CAA and DS. The input
  is a domain name, never a URL. IP addresses, single labels and names that
  are not public (`.local`, `.internal`) are refused before any question.
- A fifth agent, `awam`, holds one grant: `semak-domain`, on that host. It
  has no grant on `tabir-cf`.
- The domain does not go into the contract's log line, its audit labels or
  its errors. The labels are the role, the function and `sumber`: `awam` when
  a visitor asked, `ujian` when we did. A check from the CLI is always
  `ujian`, so our own tests are never counted as visitors.
- An unanswered DNS question is reported as unknown, never as a missing
  record. A subdomain takes `DMARC` and CAA from its nearest parent, and the
  answer says so.
- `tabir semak sedia` sets this up and is safe to run again. It funds the
  agent once (`semak.dana`, 0 unless the owner sets it) and records that. It
  does not touch the maps of the main contract: pointing them at another
  contract would cut the watcher off from its tokens.
- Host, limits, cost and amounts are in the config under `semak`. The host is
  also fixed in the contract, so changing it needs a new contract version.

## Consequences

- The agent was funded with 181,000 credits: 500 checks a day for three days
  at the measured cost, plus a fifth.
- `semak.had.jeda_ms` is 15 seconds, because a check costs about 2.5 times a
  watcher read and the two share the tenant's limits. The service in front of
  the contract also has to give way while the watcher runs.
- A name of six labels, the longest accepted, can take 15 questions. We
  measured 9.
- This is still not a hosted Tabir. Reading a Cloudflare account needs your
  own tenant and token, as in ADR-0016 and ADR-0020.

## Rollback

Leave `semak.aktif` false (the default) and remove the agent's grant. The
watcher and the dashboard do not depend on either.
