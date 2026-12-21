# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Fixed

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

[Unreleased]: https://github.com/aimanmalib/tabir/compare/v0.1.0...main
[0.1.0]: https://github.com/aimanmalib/tabir/tree/v0.1.0
