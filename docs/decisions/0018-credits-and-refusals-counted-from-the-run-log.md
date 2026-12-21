# 0018. Credits and refusals on the dashboard are counted from the run log

- Status: accepted
- Date: 2026-12-21

## Context

The dashboard showed a cost per read and the tenant balance, but not how many
credits the agents had used. Its note under "Calls denied" said every refusal
was a call the agent had no grant for. That was wrong: since the watcher
learned to top up its own agent (ADR-0014), almost every refusal is the agent
running out of credit in the middle of a run, after which the watcher tops it
up and makes the same call again. The chart also started on a day with a few
calls and nothing explained the empty days before it.

## Decision

- Credits moved are read from the watcher's run log (`larian.jsonl`, the `isi`
  field of each run): the sum of top-ups inside the dashboard window and their
  count. This is a measured figure and leads the hero as "Credits consumed".
  Only the watcher records its top-ups there, so other agents show "not
  recorded", not zero.
- An estimate is shown per agent as calls times the measured cost of a read
  (`papan.kos_baca` in the config), labelled as an estimate. No estimate is
  shown when no cost is configured.
- Refusals are matched, day by day, to the watcher's runs that recorded a
  top-up. A run that went on after its top-up accounts for one refusal per
  top-up ("topped up, the retry went through"). A run that still failed after
  its top-up accounts for one refusal per top-up plus the refused retry ("the
  retry was refused too"); when every such run moved the same amount and it was
  less than the figure Terminal 3 asked for, the page names both. A day's
  matches never exceed its refusals. The rest are shown as not matched to a
  top-up, with no cause given: the Terminal 3 log gives an outcome but no
  reason, so the page claims nothing it did not measure.
- When the watcher's first run is inside the window, the page says on which
  day, and how many runs it skipped for credit before its first complete run,
  with the highest tenant balance at those paused runs (worded as "while it
  waited", since an earlier failed run may have read more).
- The run lines carry only status, counts, balance, top-up and a skip reason
  into the build. A failure message can quote an error and stays out.
- The source link and the clone command appear only when the repository link
  answers 200 to a request with no token during a live build. A build from a
  sources file (the sample, the offline demo) keeps them.

## Consequences

`data.json` gains `penolakan`, `pindahan`, `mula` and, per agent, `anggaran`
and `dipindah`, all counts. A top-up line written before the count existed is
counted as one top-up. If the watcher ever tops up more than once for a single
refusal, the split caps the matched count at the refusals of that day.
