# Design decisions

Each design decision is recorded as a short file in [`decisions/`](decisions/); this table lists them in order.

| No. | Decision | Status | Date |
|---|---|---|---|
| [0001](decisions/0001-sdk-and-contract-toolchain.md) | SDK and contract toolchain | accepted | 2026-11-16 |
| [0002](decisions/0002-cli-runs-typescript-sources.md) | The CLI runs its TypeScript sources directly | accepted | 2026-11-16 |
| [0003](decisions/0003-posture-watcher.md) | Posture watcher: baseline, diff and alert rules | accepted | 2026-11-16 |
| [0004](decisions/0004-siasat-triage-agent.md) | `siasat` triage agent: one locked-down session per change | accepted | 2026-11-16 |
| [0005](decisions/0005-public-dashboard.md) | Public dashboard: static pages with a leak guard | accepted | 2026-11-16 |
| [0006](decisions/0006-org-agents-call-through-invoke.md) | Organisation agents call the contract through invoke() | accepted | 2026-11-25 |
| [0007](decisions/0007-dashboard-numbers-from-terminal-3.md) | Dashboard numbers come from Terminal 3 and are checked against its own count | accepted | 2026-12-05 |
| [0008](decisions/0008-watcher-stops-before-credit-runs-out.md) | The watcher stops before the credit runs out | accepted | 2026-12-17 |
| [0009](decisions/0009-sealed-accounts-join-the-watcher.md) | A sealed account joins the watcher without a config edit | accepted | 2026-12-17 |
| [0010](decisions/0010-watcher-tops-up-its-agent.md) | The watcher tops up its own agent, and what a read costs | accepted | 2026-12-17 |
| [0011](decisions/0011-live-dashboard-folder.md) | The live dashboard folder: data.json, a share card, and no empty page | accepted | 2026-12-17 |
| [0012](decisions/0012-dashboard-host.md) | Serve the dashboard from a small static container | accepted | 2026-12-17 |
| [0013](decisions/0013-pixel-world-hero.md) | A pixel world on a canvas as the dashboard hero | accepted | 2026-12-18 |
| [0014](decisions/0014-watcher-tops-up-more-than-once.md) | The watcher may top its agent up more than once in a run | accepted | 2026-12-18 |
| [0015](decisions/0015-triage-and-interactive-agents-read-for-real.md) | The triage and interactive agents read Cloudflare for real | accepted | 2026-12-18 |
| [0016](decisions/0016-no-outside-members-yet.md) | Outside users run their own tenant, not a seat in ours | accepted | 2026-12-18 |
| [0017](decisions/0017-large-share-card-and-post-media.md) | A large share card and post media served from the dashboard folder | accepted | 2026-12-21 |
| [0018](decisions/0018-credits-and-refusals-counted-from-the-run-log.md) | Credits and refusals on the dashboard are counted from the run log | accepted | 2026-12-21 |
| [0019](decisions/0019-activity-log-reads-every-page.md) | `tabir log` and `tabir guna` read every page of the window | accepted | 2026-12-21 |
| [0020](decisions/0020-outside-operators-join-for-credits-only.md) | Outside operators join the org for credits only | accepted | 2026-12-21 |
| [0021](decisions/0021-zones-by-owner-from-the-owners-list.md) | Zones by owner come from the owner's own list | accepted | 2026-12-21 |
| [0022](decisions/0022-deploy-purges-changed-static-files.md) | The deploy purges changed static files only | accepted | 2026-12-21 |
| [0023](decisions/0023-public-domain-check-has-its-own-contract.md) | The public domain check has its own contract and agent | accepted | 2026-12-22 |
| [0024](decisions/0024-public-check-service-keeps-counts-not-names.md) | The public check service keeps counts, not names | accepted | 2026-12-22 |
| [0025](decisions/0025-the-public-check-is-also-an-mcp-server.md) | The public check is also an MCP server | accepted | 2026-12-22 |
| [0026](decisions/0026-watching-a-domain-for-someone-else-has-its-own-agent.md) | Watching a domain for someone else has its own agent | accepted | 2026-12-22 |
| [0027](decisions/0027-a-watch-is-opened-by-a-key-in-its-link.md) | A watch is opened by a key in its link | accepted | 2026-12-22 |
| [0028](decisions/0028-one-agent-serves-all-our-own-watch-tests.md) | One agent serves all our own watch tests | accepted | 2026-12-22 |
| [0029](decisions/0029-checks-go-on-beside-a-watcher-run.md) | Checks go on beside a watcher run, one a minute | accepted | 2026-12-23 |
| [0030](decisions/0030-the-two-waits-of-a-visitor-show-something.md) | The two waits of a visitor show something | accepted | 2026-12-23 |
| [0031](decisions/0031-the-mcp-answer-is-in-english-with-a-schema.md) | The MCP answer is in English, with a schema | accepted | 2026-12-23 |
| [0032](decisions/0032-telegram-messages-about-a-watch.md) | Telegram messages about a watch | accepted | 2026-12-23 |
| [0033](decisions/0033-page-checks-and-mcp-checks-are-counted-apart.md) | Page checks and MCP checks are counted apart | accepted | 2026-12-23 |
| [0034](decisions/0034-a-missing-record-comes-with-one-safe-step.md) | A missing record comes with one safe step | accepted | 2026-12-23 |

A new decision adds a file in `decisions/` and a row here.
