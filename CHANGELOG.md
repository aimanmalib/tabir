# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Telegram messages about a watch: one when something changes, one when it ends, without the domain's name (ADR-0032).
  Off until a bot is named in `pantau.telegram.bot`.
- One step under each missing SPF, `DMARC` or CAA record of a check: what to add, a button that copies it, and Check again.
  A strict record is shown only for a domain that takes no mail (ADR-0034).
- An example answer for example.com under the check form, until a real answer replaces it.
- A page of our own for an address that does not exist, in both languages; the status stays 404.

### Changed

- The check page asks "Can someone send email as your domain?" and says how the check works further down.
- "Credits consumed" on the dashboard is now the estimate of what the agents used. What was moved to the watcher's agent
  stands under it.
- On a phone the dashboard shows the domain field and its button on the first screen, the tool frame shows every column,
  and every link and button is at least 44px high.
- The dashboard's first line claims only what the scan covers: no copy of the sealed token in Tabir's config, state and log
  folders. Both READMEs now say that a separate deploy tool still writes DNS with its own token.

### Fixed

- The line under the calls chart said the chart held every call Terminal 3 counted. Calls made by watch agents are not in the
  chart, so the line now gives both numbers.

## [0.3.0] - 2026-12-23

Anyone can have a domain watched, by an agent of its own.

### Added

- "Watch this domain" under an answer of the public check. Each request gets an agent with its own DID and credits, which
  reads that domain once an hour for up to 30 days (`tabir pantau tik`, ADR-0026). Our own tests all reuse one agent
  (ADR-0028).
- A private page for each watch, `/check/watch/` and `/ms/check/watch/`, opened by a key in its link: the newest answers,
  what changed and when, and Stop, which deletes the domain at once (ADR-0027).
- A check told to wait counts down to its turn and sends itself again, with Cancel beside it, and the page of a new watch
  shows the answer of the visitor's own check until its agent has read the domain (ADR-0030).
- Share under an answer and on a watch. It sends the check page's address, never the domain or the private link.
- `llms.txt`, `sitemap.xml` and the proof the official MCP Registry reads. The public check is listed there.
- The dashboard counts the domains watched for other people, with our own tests apart.
- Both READMEs have a "Watch a domain" section.

### Changed

- The public check no longer stops for the hourly watcher: one check a minute can start during a run. The watcher waits a
  minute and reads once more after HTTP 429 (ADR-0029).
- An answer starts at the top of the screen, with Watch right under the domain name.
- `check_domain` answers with English keys and declares an output schema (ADR-0031). Agents that read the old Malay keys
  need the new names.
- The dashboard's first screen says who tabir is for and counts all five agents, plus one for each watched domain. The
  credit table is one block per agent on a phone.
- The check pages have their own share cards, one in each language.
- New numbers from one dated reading and new screenshots in both READMEs.

## [0.2.0] - 2026-12-22

Anyone can check a domain, with no account and nothing to install.

### Added

- The public domain check at `/check/` and `/ms/check/`: type a domain and an agent reads its public DNS through a
  Terminal 3 contract and answers in plain words. The dashboard hero has the same field.
- `tabir-semak`, a second contract with one function, `semak-domain`. It has no storage import, so it cannot read a sealed
  token. A fifth agent, `awam`, holds its only grant (ADR-0023).
- `semak/`, the service behind the check: limits per visitor and per day, an off switch, room for the watcher, and no domain
  in any file or log line (ADR-0024).
- An MCP server at `/check/mcp` with one tool, `check_domain`, on the same limits and counts as the form (ADR-0025).
- `tabir semak sedia` sets the check up and `tabir semak <domain>` runs one from the command line, counted as our own test.
- The dashboard counts the fifth agent, with visitors' checks and our own tests apart, and draws one read in three steps.
- A page for people who want to run Tabir on their own Cloudflare account, `/run/`, starting with the free sandbox credits
  Terminal 3 gives a new tenant (ADR-0020).

### Changed

- The logo and the shared link card are indigo, like the page.
- Both READMEs have a "Check a domain" section, the current limits, new screenshots and numbers from one dated reading.

### Fixed

- The dashboard and both READMEs explain the 56 early refused calls correctly: each of 28 runs was refused twice.
- The sealed contract has its colour on the check and run pages, not only on the dashboard.

- `tabir log` and `tabir guna` read every page of the window instead of stopping at 500 rows. A page cap in the config
  (`log.had_halaman`) bounds the walk; a window cut short prints a Truncated warning and exits 3 (ADR-0019).
- `tabir log` and `tabir guna` name a configured agent's calls by its DID. Calls that failed before the contract labelled
  them, and the watcher's calls from before the label existed, showed `-` as the role instead of the agent's name.

## [0.1.0] - 2026-12-21

First tagged version, as it runs on the live dashboard.

### Added

- `tabir-cf`, a Rust contract for the Terminal 3 TEE with two functions: `cf-baca` (read-only Cloudflare GET through a
  path allowlist written in code) and `cf-purge-url` (purge up to 30 URLs in allowlisted zones).
- `tabir`, a command line for Node 22: zones, DNS records, zone settings, scoped purge, activity log, usage per agent,
  token sealing with hidden input, a token scan by hash, agent top-up and `tabir init --t3` for the Terminal 3 tenant,
  organisation, contract, agents and grants. English and Malay.
- The posture guard: compares every visible zone with a baseline and the written policy, alerts at once when a DNS-only
  name turns proxied, checks minimum TLS, and queues each change for the `siasat` triage agent.
- The `siasat` triage agent: a read-only Claude Code session that judges each change as expected, needs review or
  suspicious, with a daily limit.
- A static bilingual dashboard that shows aggregate usage and never shows zone names.
- An agent skill file, `kemahiran/tabir/SKILL.md`.
- A full README in English and Malay (`README.ms.md`): logo, dashboard screenshots in light and dark themes, how it works,
  where Terminal 3 is used, setup for your own tenant, tests and limitations.
- `demo/run.sh`: an offline walk-through against redacted fixtures, with no install and no keys.
- CI on pull requests, Dependabot (the Terminal 3 SDK stays pinned), issue and pull request templates, a security
  policy and a code of conduct.
- The watcher runs on a schedule, stops before the credit runs out, and tops up its own agent more than once a run.
- The dashboard hero is a pixel world of the agents at work. The dashboard leads with the credits moved to the agents,
  shows calls and credits per agent, splits refused calls by cause, and hides the source link while the repository is
  private.
- Shared dashboard links show a large card (1200x630) with no numbers in it.
- Both READMEs lead with dated live numbers and have a Traction section.

[Unreleased]: https://github.com/aimanmalib/tabir/compare/v0.2.0...main
[0.2.0]: https://github.com/aimanmalib/tabir/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/aimanmalib/tabir/tree/v0.1.0
