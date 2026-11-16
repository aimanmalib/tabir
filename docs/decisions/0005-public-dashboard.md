# 0005. Public dashboard: static pages with a leak guard

- Status: accepted
- Date: 2026-11-16

## Context

The dashboard is the public proof that agents use Cloudflare through
Terminal 3 without holding a token. It is published on GitHub Pages, so
anything it shows is public for good. The watcher's own records hold zone
names and record contents, which must never be published.

## Decision

- `papan/jana.js --sumber <file>` builds plain HTML with inline CSS and SVG:
  `index.html` (English) and `ms/index.html` (Malay). The language switch is
  a link; the theme switch is a few lines of first-party script. No web
  fonts, images or third party requests. Visual rules are in `docs/DESIGN.md`.
- Input (`papan/src/model.ts`, `Sumber`): calls per day and agent in the
  shape `tabir guna` reports, watcher runs, change records and triage
  verdicts, the latest token scan, the account count and the schedule.
  `kumpul()` reduces this to counts. A source that is missing stays `null`
  and the page says "not available" instead of showing zero.
- Leak guard (`papan/src/kawal.ts`): before anything is written, every
  string in the counts and the language files is checked for a hostname,
  an IPv4 or IPv6 address, or any zone name found in the sources; the
  finished page is checked for the zone names again. A hit stops the build
  with an error that names the field, never the value.
- Settings live in config (`papan.hari`, `papan.keluaran`,
  `papan.pautan_repo`); text lives in `papan/bahasa/{en,ms}.json`.
- `contoh/papan-sumber.json` is generated sample data (fake DIDs,
  `example.test` zones). Pages built from it carry a sample-data notice.

## Consequences

- The daily job only needs to produce one `Sumber` file from the Terminal 3
  usage and activity APIs plus the watcher's state, then call the generator.
- The guard can refuse a legitimate string that looks like a hostname. That
  is the intended trade: the build fails closed and someone changes the text.

## Rollback

The dashboard is independent of the CLI and the watcher. Removing the
`papan/` workspace and its config section leaves both untouched.
