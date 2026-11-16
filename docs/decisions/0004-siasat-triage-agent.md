# 0004. `siasat` triage agent: one locked-down session per change

- Status: accepted
- Date: 2026-11-16

## Context

The watcher (ADR 0003) finds DNS changes but cannot tell a planned deploy
from a hijack. A person can, given a few minutes and the deploy history.
The design asks an AI agent to make that first call within 15 minutes,
without giving it anything it could misuse: no token, no write access, and
no trust in the record text it is judging.

## Decision

- After every watcher run, `pengawal/jalan.js` drains the queue
  `siasat/barisan.jsonl` (`pengawal/src/triage.ts`). Each change gets one
  non-interactive Claude Code session (`siasat.arahan`, `-p`, model from
  config) built by `pengawal/src/siasat.ts`.
- The session can only do what the prompt claims it can:
  - `--tools Bash,Read`; allowed without a prompt: `tabir cf zon|dns|tetapan`
    and `Read` on listed files (`siasat.rujukan`, `sejarah.jsonl`, the
    matching repo's `deploy/CURRENT_TAG`). Purge, edits, web and subagents
    are denied. `--permission-mode dontAsk`, no MCP servers, no user or
    local settings, an empty working folder.
  - `TABIR_AGEN=siasat` plus `TABIR_AGEN_KUNCI=siasat`: the CLI refuses any
    other agent, so the session cannot borrow the `deploy` key.
- The change and the deploy history (`git log` of the repo mapped in
  `siasat.repo_domain`, last `git_jam` hours) go in `<data>` blocks as JSON
  with `<`, `>` and `&` escaped, so record text cannot close its marker.
  Placeholders are filled in one pass and never expanded inside data.
- The answer must be one JSON object (`keputusan`, `sebab`, `bukti[]`,
  `tindakan_cadangan`) or the session counts as failed. Code, not the
  model, raises `dijangka` to `perlu_semak` when the record text matches
  `siasat.corak_suntikan` (text that addresses an agent).
- `dijangka` → `info`, `perlu_semak` → `warn`, `mencurigakan` → `critical`
  (`siasat.tahap`). Each outcome is a `baris: "keputusan"` line in
  `sejarah.jsonl` with detection time, decision time and seconds between.
- Limits: `siasat.had_sehari` sessions a day (counted before launch), then
  one `warn` summary and the rest recorded as over the limit;
  `siasat.had_saat` per session; `siasat.bajet_minit` per drain, the rest
  stays queued for the next run. A failed session is recorded and reported
  once, never retried. An empty `siasat.arahan` leaves the queue alone.
- `kemahiran/tabir/SKILL.md` is the tool guide, included in the prompt. It
  is not installed anywhere globally.

## Consequences

- Under cron the session needs Claude Code on PATH: `siasat.path_tambahan`.
- Triage runs inside the watcher's lock, so a long drain can make the next
  hourly run skip; `bajet_minit` keeps that rare.
- The injection floor is a pattern list. It is a backstop for the model's
  own judgement, not a filter that catches everything.
