# Dashboard design (`papan/`)

The dashboard is a public proof page. Someone who has never heard of tabir opens it from the README or the
submission and needs to see three things in under ten seconds: AI agents are doing real Cloudflare work, they do it
without holding a token, and every number comes from the Terminal 3 audit log, not from us.

## Audience and job

- **Readers:** reviewers, and operators who run more than one Cloudflare account and are wary of handing agents a token.
- **Job:** show the claim (no copy of the sealed token on disk), then the evidence (calls per agent per day, denied calls,
  changes found and how they were judged), then the method (how often agents run and why).
- **Not a console.** Nothing is clickable except the language switch, the theme switch, the disclosures (data table,
  questions), the video (its poster and button are one link), the repository link and the public domain check (below).

## The public domain check (`/check/`, ADR-0023)

One form, one job: type a domain, get plain sentences back. On the dashboard it sits in the hero under the claim, as
the page's one primary button; it hands the name to `/check/` through the tab's session storage (never the address)
and the check page asks the service. The field and its button are a single slot outlined in ink, the same idea as the
contract's slot in the curtain. While the agent works, one pixel in the public agent's umber steps along the status
line. Told to come back in a while, the page counts down to the visitor's turn, sends the same name again by itself
(twice at most) and offers Cancel, outlined, under the line. The answer is one flat panel: the name in monospace, the time and DNS questions asked, then one row per part
(web addresses, mail, SPF, `DMARC`, CAA, `DNSSEC`) with a drawn mark (tick, dash, exclamation, dots) whose colour
follows the state, and each address tagged Cloudflare or visible. Below: visitor checks, visitors and our own tests as
figures, and the newest visitor checks as log number and time (rebuilt hourly). Between the answer and the counts, one
settings line for agents that want the same check over MCP (ADR-0025), wrapped rather than scrolled so a phone shows it whole. Text in `papan/bahasa`; the example
name, limits and Cloudflare's ranges in the `semak` config (`semak.aktif` false = no form, the page says it is closed).
A link to the page previews with its own card, one for each language (`scripts/tangkap-kad.py --semak`): the question, the
curtain, the answer panel for a made-up name. Last in the answer, after the watch,
an outlined Share button opens the system's share sheet, or WhatsApp where there is none; a sentence says that the domain is not
sent. Without JavaScript the hero shows a link and the check page a sentence. The browser script (`papan/src/semak.js`)
writes answers with `textContent` only.

The page speaks to someone who owns a domain and may know nothing about DNS: the question is about their email, and what
Tabir is comes further down, under "How the check works". Until the first answer, a marked and dated example for the
example name fills the answer's place, in the same panel and written by the same script. A missing SPF, `DMARC` or CAA
record gets one step under its row (ADR-0034): a sentence with the record in monospace, outlined copy buttons, and Check
again as a text button. On an iPhone 13 the question, the field and its button fit the first screen in both languages.

## The watched domain (`/check/watch/`, ADR-0027)

On an answer the check page offers one thing, watch this domain, twice: one sentence and the button right under the name,
so it is on the first screen of a phone, and the full explanation at the end. Both buttons are one request. A new answer
scrolls to the top of the screen; focus alone would centre it and hide its first lines. The page behind the link answers one question, what
changed, in this order: the days of the watch as folds of the curtain (indigo up to today, turmeric where something
changed, pale for the days to come) with the same facts in a sentence, the newest answer in the check page's own panel,
and the list of changes. Copy the link is the primary button because the link cannot be recovered; Stop is outlined and
asks once more in place, in madder. Share stands apart from both, after the answer, and says that it does not send the private link. In one column the answer comes before the pixel world. States with their own
sentence: waiting for the agent (with the answer of the visitor's own check already in the panel, labelled as such), last read failed, paused by us, out of credits, stopped, unknown link. On the dashboard
the counts are other people's only; while there are none, one sentence says when it opened (`pantau.dibuka`) and how to
ask, instead of zeros. The check page does the same for its visitors (`semak.dibuka`).

## The page for a missing address (`404.html`, `ms/404.html`)

One sentence with two ways on, check a domain or go back to the dashboard, beside the same pixel world. nginx serves it
at any depth with the status still 404, in Malay under `/ms/`, so its links start at the site's root.

## Concept: the veil, lived in

*Tabir* means curtain. The hero is a small pixel world drawn on a canvas (`papan/src/dunia.js`, inlined): an office
on the left with one desk per agent (five, two a row; the agents of domains watched for other people share a sixth, with
a lamp for each domain), a pleated curtain in the middle with the sealed contract hanging in front of it,
and Cloudflare on the right as a cloud with one square per zone. Agents that have calls in the window get up, walk to
the curtain and hand a request through the contract's slot; the request travels on to Cloudflare, one zone square
lights, and the answer comes back; the public check and the domain watch read public DNS, so theirs go to the cloud and
light no square. How often each agent goes follows its real share of calls, and a refused call
bounces back red at the rate the log shows. Agents with no calls stay at their desks with their screens dark. The
canvas only gets counts (role, calls, zones, refused), never a name, and the caption below it lists the same numbers
as text. This replaced the earlier CSS-only curtain after review asked for a world with characters (ADR-0013).

Under the world on the dashboard, the same trip stands still as three steps (`papan/src/rajah.ts`): agent, Terminal 3
contract, Cloudflare, each a pixel sprite with one sentence, joined by two lanes, the request out in the watcher's
indigo and the answer back in green. It says in words what the canvas acts out, and fills the hero's right column beside
the domain field. On a phone the steps stack and the lanes run down.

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

Pixel people use `--kulit-1`, `--kulit-2` (alternating skin tones) and `--rambut` (hair); these are the same in both
themes. Agent bands: watcher `--nila`, triage `--hijau`-teal mix, interactive `--kunyit`, deploy `--kesumba`,
public check `--ej-awam` (umber, far from the other bands under common colour blindness too),
domain watch `--ej-pantau` (olive). Every colour
pair used for text passes WCAG AA on its ground in both themes. Colours live only in `papan/src/gaya.css` custom
properties; the SVG uses `currentColor` and classes, never hex values.

**Type.** System faces only (no web font, no third party request). Headings and the hero line use a book serif stack
(`Iowan Old Style`, `Palatino`, `Georgia`) with old-style figures; body and numbers use the system sans with tabular
figures. Agent identifiers (DIDs) use the system monospace face because they are identifiers, not labels. Scale:
1.25 ratio from 1rem; hero line `clamp(2rem, 6vw, 3.6rem)`.

**Header.** The brand mark from `brand/logo.svg` is inlined before the name (2.25rem square, hidden from screen
readers because the name follows it), so the header carries a real mark without a request. The mark wears
the page's indigo (`#2A2970` ground, `#F6F7FB` letter, `#A9A5F5` slot) in both themes; it is the one asset whose fills
are written in the file, because the same file is also the icon and the logo.

**Layout.** One left-aligned column, max 68rem, body text max 64ch.

```
 [T] tabir                                 [EN | BM] [theme]
 ┌──────────────────────────────────────────────────────────┐
 │ No copy of the sealed token on disk.     checked <time>  │
 │ who it is for, what the agent does, how many agents      │
 │  agents ──────┤ ║║║ sealed ║║║ ├────── Cloudflare        │
 │  one read: agent ⇄ Terminal 3 contract ⇄ Cloudflare      │
 └──────────────────────────────────────────────────────────┘
 One read, as the agent sees it   [tool frame: real `tabir cf dns example-zone`
   output of one zone from the newest run, names and values hidden, capped by
   papan.alat_baris; the run's last watcher call on the Terminal 3 log under it;
   no completed run = no frame]
 [video: only when papan.video.url is set; poster from papan.video.poster]
 Calls per agent per day     [pleated stacked bars, 14 days]
                             (table in <details>)
 Denied   Zones watched   Accounts   Last run
 Changes found: n   [expected | needs review | suspicious]
 Agents: role · DID (short) · calls in window
 Try tabir (offline demo command) · Questions (five, in <details>)
 How these numbers are made (method and disclosure)
 footer: generated <time> from the Terminal 3 activity log
```

## Motion

The pixel world is the one moving thing: agents walk at about 12 frames a second, and the curtain sways a pixel
either way. It pauses when the canvas is off screen or the tab is hidden, and under `prefers-reduced-motion` it draws
one still frame. No blur or backdrop filter anywhere, animated or not (WebKit crashes on animated blur).

## Rules

- No zone name, IP address, client name or DNS record content appears on the page. The generator refuses to write
  the page if any string in its input looks like a hostname or an IP, or matches a zone name it was given.
- Static pages in two languages: the dashboard (`index.html`, `ms/index.html`), the run page (`run/`) and the check
  page (`check/`). The language switch is a plain link. The only addresses a page carries are Cloudflare's published
  ranges in the check page's data block (config, dated); a visitor's own answer is drawn in their browser only.
- Text comes only from `papan/bahasa/{en,ms}.json` (same keys).
- Light and dark follow the system; the theme switch overrides and remembers the choice in local storage.
- Must fit 320 px wide without horizontal scroll; tested in Chromium and WebKit (iPhone 13).
- Every link and button is at least 44px high to a finger, links inside a sentence included (padding, not bigger text).
- On the dashboard the domain field comes before the sentences about the agents and the last scan: on an iPhone 13 the
  field and its button fit the first screen in both languages. The tool frame shows all its columns there, with the log
  line wrapped under its label; a narrower phone scrolls the table inside the frame.
- "Credits consumed" leads with the estimate, the sum of the table's column, and says that it is one. What was moved to
  the watcher's agent is the small line under it. If an agent with calls has no measured cost, the moved figure leads.
- On a phone the credit table is one block per agent, each figure beside its column name; no column is cut off.
- Refusals are one line per cause: the figure, then what it stands for.
- The chart has a data table equivalent; SVG has `role="img"` and a text label.

## Do not

- Cards with identical shadows, gradient washes, glass panels, ALL CAPS eyebrows, emoji, arrows appended to links.
- Third party scripts, fonts, analytics or images.
- Estimated numbers. If a source is missing, the figure says it is unavailable instead of showing zero.
