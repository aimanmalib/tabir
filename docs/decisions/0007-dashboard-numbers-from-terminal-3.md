# 0007. Dashboard numbers come from Terminal 3 and are checked against its own count

- Status: accepted
- Date: 2026-12-05

## Context

The dashboard claims that the agents use Cloudflare through Terminal 3. A
chart drawn from our own records would ask the reader to trust us. Terminal 3
already keeps the activity log of every call the organisation's agents make,
and it can count those calls itself.

The activity log comes in pages of at most 1000 rows. A page can be short or
empty while more rows remain, so only the cursor says when the log has ended.
The signed usage report (`getOrgUsageReport`) returns its body as opaque
base64 bytes whose layout the SDK does not describe. The per-window count
(`getOrgActivityCountForWindow`) is documented to agree with the activity
log's agent rows over whole UTC days.

## Decision

- `node papan/jana.js --t3` builds the sources itself: the activity log
  (agent calls only, every page until the cursor ends, at most
  `papan.had_log` rows), the watcher's `larian.jsonl` and `sejarah.jsonl`, a
  fresh token scan, the number of sealed read accounts and the agent DIDs.
  `--simpan-sumber <file>` keeps the sources for inspection; they hold zone
  names and are never published.
- For the complete UTC days of the window (today is left out because it is
  not over), the generator reads Terminal 3's own count of agent calls and
  sets it beside the number of log rows for the same days. The page states
  both numbers under the chart: a check mark when they agree, a warning
  mark and both figures when they do not, or when the log stopped at its
  row cap. A disagreement still builds the page and is also printed on
  stderr, so the daily job's log shows it.
- Rows without a role label are named by the agent's DID.
- The signed usage report is not used until its body format is documented.

## Consequences

- One extra Terminal 3 call per daily build, which is the check itself.
- A reader can compare the figure on the page with the organisation's usage
  page on Terminal 3.

## Rollback

Build from a sources file with `--sumber` as before; a file without the
`semakan` field renders without the check line.
