# Dashboard design (`papan/`)

The dashboard is a public proof page. Someone who has never heard of tabir opens it from the README or the
submission and needs to see three things in under ten seconds: AI agents are doing real Cloudflare work, they do it
without holding a token, and every number comes from the Terminal 3 audit log, not from us.

## Audience and job

- **Readers:** reviewers, and operators who run more than one Cloudflare account and are wary of handing agents a token.
- **Job:** show the claim (no token on disk), then the evidence (calls per agent per day, denied calls, changes found
  and how they were judged), then the method (how often agents run and why).
- **Not a console.** Nothing is clickable except the language switch, the theme switch, the data table disclosure and
  the repository link.

## Concept: the veil

*Tabir* means curtain. The page is built around one drawing: agents on the left, Cloudflare on the right, and a
pleated curtain between them where the token lives, sealed. Lines from each agent pass through the curtain. Nothing on
the agent side ever touches the token. This drawing is the hero and the only decorative element on the page.

The pleats come back once, as the daily calls chart: each day is a narrow column of stacked agent bands, so the chart
reads like folded fabric. Everything else is plain text and numbers.

## Tokens

| Name | Light | Dark | Use |
|---|---|---|---|
| `--kertas` (ground) | `#E9ECF4` | `#151A2C` | page |
| `--lapik` (surface) | `#F6F7FB` | `#1D2338` | the curtain panel and the table |
| `--dakwat` (ink) | `#1A1F36` | `#E4E7F3` | text |
| `--kelabu` (muted) | `#555C78` | `#A3A9C4` | secondary text, axes |
| `--nila` (indigo) | `#3B3A8F` | `#A9A5F5` | curtain, links, the watcher agent |
| `--hijau` (sealed) | `#17694F` | `#63CDA2` | zero-token result, expected changes |
| `--kesumba` (madder) | `#A3304A` | `#F28AA0` | denied calls, suspicious changes |
| `--kunyit` (turmeric) | `#8A5A00` | `#E9B75A` | needs-review changes, the deploy agent |

Agent bands: watcher `--nila`, triage `--hijau`-teal mix, interactive `--kunyit`, deploy `--kesumba`. Every colour
pair used for text passes WCAG AA on its ground in both themes. Colours live only in `papan/src/gaya.css` custom
properties; the SVG uses `currentColor` and classes, never hex values.

**Type.** System faces only (no web font, no third party request). Headings and the hero line use a book serif stack
(`Iowan Old Style`, `Palatino`, `Georgia`) with old-style figures; body and numbers use the system sans with tabular
figures. Agent identifiers (DIDs) use the system monospace face because they are identifiers, not labels. Scale:
1.25 ratio from 1rem; hero line `clamp(2rem, 6vw, 3.6rem)`.

**Header.** The brand mark from `brand/logo.svg` is inlined before the name (2.25rem square, hidden from screen
readers because the name follows it), so the header carries a real mark without a request. The mark keeps its own
colours: it is the one asset whose fills are not palette properties.

**Layout.** One left-aligned column, max 68rem, body text max 64ch.

```
 [T] tabir                                 [EN | BM] [theme]
 ┌──────────────────────────────────────────────────────────┐
 │ Zero Cloudflare tokens on disk.          checked <time>  │
 │ 4 agents · 6 accounts · 31 zones                         │
 │  agents ──────┤ ║║║ sealed ║║║ ├────── Cloudflare        │
 └──────────────────────────────────────────────────────────┘
 Calls per agent per day     [pleated stacked bars, 14 days]
                             (table in <details>)
 Denied   Zones watched   Accounts   Last run
 Changes found: n   [expected | needs review | suspicious]
 Agents: role · DID (short) · calls in window
 How these numbers are made (method and disclosure)
 footer: generated <time> from the Terminal 3 activity log
```

## Motion

One moment: on load, the agent lines draw towards the curtain once (stroke dash, 900 ms). Off under
`prefers-reduced-motion`. No blur or backdrop filter anywhere, animated or not (WebKit crashes on animated blur).

## Rules

- No zone name, IP address, client name or DNS record content appears on the page. The generator refuses to write
  the page if any string in its input looks like a hostname or an IP, or matches a zone name it was given.
- Two static pages: `index.html` (English) and `ms/index.html` (Malay). The language switch is a plain link.
- Text comes only from `papan/bahasa/{en,ms}.json` (same keys).
- Light and dark follow the system; the theme switch overrides and remembers the choice in local storage.
- Must fit 320 px wide without horizontal scroll; tested in Chromium and WebKit (iPhone 13).
- The chart has a data table equivalent; SVG has `role="img"` and a text label.

## Do not

- Cards with identical shadows, gradient washes, glass panels, ALL CAPS eyebrows, emoji, arrows appended to links.
- Third party scripts, fonts, analytics or images.
- Estimated numbers. If a source is missing, the figure says it is unavailable instead of showing zero.
