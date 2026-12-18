# 0015. The triage and interactive agents read Cloudflare for real

- Status: accepted
- Date: 2026-12-18

## Context

On 2026-12-18 a project on the same host added a DNS record. The watcher saw
it in its 12:45 UTC run and handed it to `siasat`. The session gave a verdict
in 93 seconds, but without reading Cloudflare: two of its tool calls were
denied.

- It piped `tabir cf dns … --json` into another program. The session only
  allows `tabir cf zon|dns|tetapan` on their own, so the whole command was
  denied.
- One of the listed reference files is a symlink. Claude Code checks a Read
  against the link's target, and the target had no rule.

A manual run of the same read then failed too: with no `--akaun`, the CLI
read every configured account, and one configured account has no sealed
token yet. The watcher already skips such accounts (ADR-0009); the CLI did
not.

## Decision

- The prompt and the skill file say to run each `tabir` command on its own,
  with no pipe, `&&` or second program.
- A listed file that is a symlink gets a Read rule for its target as well
  (`aturanBaca`).
- Without `--akaun`, `tabir cf` reads the accounts the watcher reads (sealed
  ones, `pecahAkaun`). Before any token is sealed it keeps the configured list.
- Inside a triage session (`TABIR_AGEN_KUNCI` is the `siasat` agent) a read
  that finds its agent out of credit tops it up once with `dana.isi` and tries
  again, under the same `dana.henti_baki` guard as the watcher (ADR-0014). The
  tenant balance is read only when a top-up is about to happen.
  `siasat.isi_sendiri` turns this off. The wrapper moved from the watcher to
  `cli/src/isi.ts` so both use one copy.
- `kemahiran/tabir/README.md` explains how to install the skill in a single
  project, with the agent pinned to `interaktif`. It is not installed for
  every session on the machine.

## Evidence

- The same change was triaged again with the fixed session limits. 0 denials,
  verdict `dijangka` after 63 seconds. The session read the zone's records
  and found that the new record's address is shared by other allowed records
  in that zone. Terminal 3 log: four `cf-baca` calls by the `siasat` agent, all
  `success`, sequence numbers 482240 to 482252.
- One interactive session in a scratch project with the skill installed this
  way answered "how many zones does each account have" with a single
  `tabir cf zon --json` (83 and 2, which matches the watcher's 85 zones).
  Terminal 3 log: two `cf-baca` calls by the `interaktif` agent, both
  `success`, sequence numbers 482429 and 482433.
- Claude Code ignores a project's `permissions.allow` until the folder is
  trusted. The install notes say so, and give `--settings` for one-off runs.
- Purge through the `deploy` agent is still built but not turned on: no purge
  token is sealed.

## Consequences

- Triage verdicts can now rest on a live read, not on the registry alone.
- A triage session may move `dana.isi` credits from the tenant to the
  `siasat` agent once per read command. That is at most `siasat.had_sehari`
  sessions a day, and never below `dana.henti_baki`.
