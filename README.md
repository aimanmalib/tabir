<p align="center"><img src="brand/logo-512.png" width="112" height="112" alt="Tabir"></p>

<h1 align="center">Tabir</h1>

<p align="center"><img src="https://img.shields.io/badge/licence-MIT-181818" alt="MIT licence"> <img src="https://img.shields.io/badge/runs%20on-Terminal%203%20TEE-ff2f00" alt="Runs on Terminal 3 TEE"> <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.18-181818" alt="Node 22.18 or newer"></p>

<p align="center"><b>Cloudflare for AI agents, with the token sealed in a Terminal 3 contract.</b> · <i>Cloudflare untuk ejen AI, dengan token dimeterai dalam kontrak Terminal 3.</i><br>
<a href="https://youtu.be/koF5rEQDe6s"><b>▶︎ Demo video, 71 s</b></a> · <a href="https://tabir.sasateguh.com/check/">Check a domain</a> · <a href="#watch-a-domain">Watch a domain</a> · <a href="https://tabir.sasateguh.com/">Live dashboard</a> · <a href="#judges-in-2-minutes">Judges in 2 minutes</a> · <a href="#try-it-offline">Offline demo</a> · <a href="#limitations">Limitations</a> · <a href="README.ms.md">Bahasa Melayu</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://github.com/sasateguh">Sasa Teguh</a></p>

On 23 December 2026 at 15:07 UTC the live dashboard showed 15,986 testnet contract calls from 4 agent DIDs, 89 Cloudflare zones read from 3 sealed accounts, and 652,000 credits moved to the watcher's agent.

<p align="center"><img src="docs/images/screenshot-desktop.png" width="640" alt="Tabir live dashboard on desktop, 23 December 2026"> <img src="docs/images/screenshot-mobile.png" width="180" alt="Tabir live dashboard on iPhone, 23 December 2026"></p>

<p align="center"><i>The live dashboard on 23 December 2026. It shows counts only, never zone names.</i></p>

<details><summary>Dark theme</summary>

<p align="center"><img src="docs/images/screenshot-desktop-dark.png" width="640" alt="Tabir dashboard on desktop, dark theme"> <img src="docs/images/screenshot-mobile-dark.png" width="180" alt="Tabir dashboard on iPhone, dark theme"></p>

</details>

**Tabir lets AI agents read Cloudflare without ever holding a Cloudflare token.** The token is sealed inside a Terminal 3
TEE contract. Each agent has its own DID and can only call the functions its grant allows. Anyone can try one of them now:
[check a domain](https://tabir.sasateguh.com/check/), with no account and nothing to install. Press Watch under the answer and
the domain gets an agent of its own.

## Judges in 2 minutes

1. **[Check a domain](https://tabir.sasateguh.com/check/).** Type any domain. An agent reads its public DNS through a
   Terminal 3 contract and answers in plain words. Press **Watch this domain** under the answer and one more agent reads
   that domain every hour ([how it works](#watch-a-domain)).
2. **Open the [live dashboard](https://tabir.sasateguh.com/).** It is rebuilt every hour from Terminal 3:
   the org, tenant and five agent DIDs, calls per agent per day, refused calls, tenant credit and the newest activity-log
   `seq_no`. Its call count is checked against Terminal 3's own daily count, and the page says whether they match.
3. **Run the offline demo** (below). One command, no install, no keys. It shows an agent's purge attempt being refused.
4. **Read the contract.** [`kontrak/src/fungsi.rs`](kontrak/src/fungsi.rs) holds the path allowlist; the token never leaves the TEE.
5. **Read the rules we keep.** [What Tabir will not do](#what-tabir-will-not-do) and [Limitations](#limitations), including
   why the watcher pauses itself when credit runs low.

Built for the **Terminal 3 Build+Scale Agent Micro Grant** (DoraHacks, November to December 2026). The first commit of this
repository is `eea2000`. Everything after it was written for this event.

## Check a domain

**[tabir.sasateguh.com/check](https://tabir.sasateguh.com/check/)** answers one question for anyone: what can the public see
of this domain? Type a name and Tabir's fifth agent, `awam`, asks public DNS through a contract of its own, `tabir-semak`,
in the Terminal 3 TEE. The answer covers web addresses (and whether they are Cloudflare's), mail servers, SPF, `DMARC`, CAA
and `DNSSEC`.

A missing SPF, `DMARC` or CAA record comes with one step: what to add, with a button that copies it. A strict record that
could block mail is shown only for a domain that takes none ([ADR-0034](docs/decisions/0034-a-missing-record-comes-with-one-safe-step.md)).

- **No account and nothing to install.** Each check is one real contract call, about 101 credits, paid by us.
- **The name is not kept.** It is not stored or logged by us, and Terminal 3's log records the call without it.
- **Checks from outside and our own tests are counted apart**, by a label the contract puts on each call. At 2026-12-23 15:07 UTC the log held
  5 checks from outside and 12 tests of ours. Checks from the page and checks by AI agents over MCP also have separate counts,
  from 23 December 2026 on ([ADR-0033](docs/decisions/0033-page-checks-and-mcp-checks-are-counted-apart.md)). The check page shows the current numbers.
- **Limits:** 10 checks an hour for each visitor and 500 a day in all, one at a time. While the hourly watcher runs, usually
  8 to 17 minutes, one check a minute can start, because both share one Terminal 3 rate limit
  ([ADR-0029](docs/decisions/0029-checks-go-on-beside-a-watcher-run.md)).
- **It cannot reach a Cloudflare token.** `tabir-semak` has no storage import, and its agent has no grant on `tabir-cf`
  ([ADR-0023](docs/decisions/0023-public-domain-check-has-its-own-contract.md), [ADR-0024](docs/decisions/0024-public-check-service-keeps-counts-not-names.md)).

Agents can make the same check. It is an MCP server with one tool, `check_domain`, on the same limits, and it is listed in
the official [MCP Registry](https://registry.modelcontextprotocol.io/) ([ADR-0025](docs/decisions/0025-the-public-check-is-also-an-mcp-server.md)):

```json
{"mcpServers":{"tabir":{"type":"http","url":"https://tabir.sasateguh.com/check/mcp"}}}
```

## Watch a domain

Under every answer of the [domain check](https://tabir.sasateguh.com/check/) there is a **Watch this domain** button. Press
it and that domain gets an agent of its own, with its own DID and its own credits. The agent reads the domain's public DNS
once an hour for up to 30 days, and a private page shows the newest answers and what changed.

<p align="center"><img src="docs/images/screenshot-watch.png" width="260" alt="The private page of a watched domain on a phone: day 1 of 30, nothing has changed so far"></p>

<p align="center"><i>A watch of <code>example.com</code> on the live page, 23 December 2026. It was our own test and is counted as one.</i></p>

- **One request, one agent.** No agent is made without a request, and the domain check's agent is not shared
  ([ADR-0026](docs/decisions/0026-watching-a-domain-for-someone-else-has-its-own-agent.md)).
- **The link is the key.** There is no account. The key sits after the `#`, which browsers do not send, and we keep only its
  hash. Anyone with the link can read and stop the watch, and a lost link cannot be recovered ([ADR-0027](docs/decisions/0027-a-watch-is-opened-by-a-key-in-its-link.md)).
- **Stop deletes the domain and its answers at once.** The agent's key goes within about 20 minutes. Its DID stays on
  Terminal 3 without a key. A watch nobody stops ends by itself after 30 days.
- **Limits:** 40 domains at once, one in each browser, three requests a day from one address. Watch agents wait while the
  hourly watcher runs; a check does not have to ([ADR-0029](docs/decisions/0029-checks-go-on-beside-a-watcher-run.md)).
- **Our tests stay apart.** They all reuse one agent, so testing adds no DID ([ADR-0028](docs/decisions/0028-one-agent-serves-all-our-own-watch-tests.md)).
  At 2026-12-23 15:07 UTC there were 0 requests from other people and 4 tests of ours.

## Traction

From the [live dashboard](https://tabir.sasateguh.com/) at 2026-12-23 15:07 UTC. It is rebuilt every hour from the Terminal 3
activity log. The first four do real ops work on the operator's own zones. The fifth answers the public
[domain check](#check-a-domain). Each [watched domain](#watch-a-domain) adds one more. Nothing runs to raise a count.

| Agent | DID | Calls, last 14 days | Estimated credits | Credits moved |
|---|---|---:|---:|---:|
| watcher | `did:t3n:01f1be…08d4` | 15,950 | 653,950 | 652,000 in 82 top-ups |
| triage | `did:t3n:928e82…4640` | 13 | 533 | not recorded |
| interactive | `did:t3n:d520b3…779c` | 6 | 246 | not recorded |
| deploy | `did:t3n:23af86…e2aa` | 0 | 0 | not recorded |
| public check | `did:t3n:d87efa…cf3c` | 17 | 1,717 | 181,000 once, at setup |

Estimated credits = calls × the measured cost: 41 for one read (17 December) and 101 for one public check
(22 December). Credits moved = the top-ups the watcher's run log records, and the one transfer to the public check's agent.
Of the 17 public checks, 5 came from outside and 12 are our own tests.

- **Calls per day, first four:** 118 on 17 Dec, 4,378 on 18 Dec, 2,464 on 19 Dec, 2,465 on 20 Dec, 2,463 on 21 Dec,
  2,463 on 22 Dec, and 1,618 on 23 Dec by 15:07 UTC.
- **Why the chart starts on 17 December:** the watcher went live that day. Until 18 December it paused itself 29 times
  instead of calling; while it waited, the tenant held at most 12,307 credits.
- **Refused calls, 116 in all.** 54: the agent ran out of credit mid-run, was topped up, and the retry went through.
  56: 28 early runs were refused twice. On 18 December, 27 of them were refused once with an empty agent and once more
  when the 4,000-credit top-up ran out after 98 reads. The first run, on 17 December, retried in the same second as its
  top-up. 18 December is higher for the same reason: those 27 runs were tried again every 15 minutes until the top-up was
  raised to 10,000 credits ([ADR-0014](docs/decisions/0014-watcher-tops-up-more-than-once.md)).
  6: not matched to a watcher top-up (the activity log does not say why a call was refused).
- **Pace:** DNS once an hour and zone settings every 6 hours, about 100 reads an hour (2,464, 2,465,
  2,463 and 2,463 calls on 19 to 22 December). That stays under the rate limit measured on 17 December, about 14 reads in 30 seconds
  ([ADR-0010](docs/decisions/0010-watcher-tops-up-its-agent.md)).
- **Count check:** the dashboard's count equals Terminal 3's own daily count, 14,359 and 14,359 for 10 to 22 December.
  Both counts include 4 calls from our own Watch tests. The chart and the table leave those 4 out.
- **Changes caught:** 8 across 89 zones in 3 accounts. 5 were expected and 3 went to the operator for review.

## Try it offline

```sh
git clone https://github.com/aimanmalib/tabir && cd tabir
bash demo/run.sh               # TABIR_BAHASA=ms for Malay
```

Needs Node 22.18 or newer, nothing else: no `npm install`, no keys, no network. Terminal 3 and Cloudflare are mocked
with redacted fixtures (fake zones under `example.test`). In well under a minute the demo lists zones as an agent, has the
guard agent's purge attempt denied, records a baseline, catches a DNS-only name that turned proxied, shows the activity
log and usage per agent, scans for tokens and builds the dashboard into `demo/keluaran/`.

## Why

Our operations agents (a scheduled guard, a triage agent and interactive coding sessions) need to see DNS records and zone
settings across several Cloudflare accounts. Handing them an API token puts that token in a model's context. A single prompt
injection could then read or change DNS for every business those accounts serve. Without a token the agents
cannot read, and then nobody checks the written posture rules (which names stay DNS-only, which are proxied, minimum TLS 1.2)
between manual reviews.

Tabir closes that gap without giving the agents a secret.

## How it works

```text
 agents (own DID each)          Terminal 3 TEE                       Cloudflare
 pengawal   ─┐               ┌──────────────────────────┐
 siasat     ─┼── invoke() ──▶│ tabir-cf contract         │── GET ──▶  api.cloudflare.com
 interaktif ─┤   + grant     │  path allowlist in code   │            (read-only token)
 deploy     ─┘               │  sealed token, never out  │── purge ─▶ (separate token, off
                             └──────────────────────────┘            until the owner seals it)
```

- A Rust contract, `tabir-cf`, runs in the Terminal 3 TEE. It exposes two functions: `cf-baca` (read-only GET, path
  allowlist written in code) and `cf-purge-url` (purge up to 30 URLs, only in allowlisted zones).
- The owner seals read-only Cloudflare tokens into the contract's secret map with `tabir rahsia meterai`. The agents, the
  host and the developer who built this never see them. Only a hash of each token stays on disk, so `tabir periksa-rahsia`
  can prove no copy of the token is lying around.
- Four operations DIDs (`pengawal`, `siasat`, `interaktif`, `deploy`) each get the smallest grant they need. The guard cannot
  purge. Only `deploy` may ever purge, and only once a purge token exists. A fifth, `awam`, can only run the public domain
  check, in a separate contract. Each watched domain gets one more, and it can only make that same check.
- An hourly posture guard compares every visible zone against a baseline and the written policy. When something changes,
  the `siasat` agent (a non-interactive Claude session limited to read-only `tabir` commands) explains the change and says
  whether it was expected.
- A bilingual (English and Bahasa Melayu) dashboard, served from our own host and rebuilt every hour, shows aggregate
  usage. It never shows zone names.

## Where we use Terminal 3

| What | File |
| --- | --- |
| The contract: path allowlist, input checks, sealed secret lookup, outbound call | [`kontrak/src/fungsi.rs`](kontrak/src/fungsi.rs), [`kontrak/src/sahkan.rs`](kontrak/src/sahkan.rs), [`kontrak/src/hos.rs`](kontrak/src/hos.rs) |
| Agent calls through `invoke()`, activity log paging, the official daily call count | [`cli/src/t3n.ts`](cli/src/t3n.ts) |
| Tenant setup: register the contract, create the operations agents, write grants with `updateMemberDelegation` | [`cli/src/t3n-sedia.ts`](cli/src/t3n-sedia.ts), [`cli/src/sedia.ts`](cli/src/sedia.ts) |
| Sealing a token into the contract's secret map | [`cli/src/rahsia.ts`](cli/src/rahsia.ts) |
| The public check: its own contract, and the service in front of it with the limits | [`kontrak-semak/src/`](kontrak-semak/src/), [`semak/src/`](semak/src/) |
| An agent for each watched domain: create it, fund it, allow it one DNS host, read, stop | [`cli/src/pantau.ts`](cli/src/pantau.ts), [`cli/src/t3n-sedia.ts`](cli/src/t3n-sedia.ts) |
| Dashboard numbers read back from Terminal 3, checked against its own count | [`papan/src/sumber.ts`](papan/src/sumber.ts) |
| Why each of these choices was made | [`docs/DECISIONS.md`](docs/DECISIONS.md) |

## Run Tabir on your Cloudflare

If you keep websites on Cloudflare and want agents to check DNS records and zone settings without holding the API token,
you can run Tabir in your own Terminal 3 tenant. Your token is sealed in your tenant, not ours, and we never ask for it.
We send starting credits once to the Terminal 3 DID of anyone who asks in writing. Who it is for, what you run, what we
record and how to ask are on the [operator page](https://tabir.sasateguh.com/run/).

## Run it on your own tenant

You need a Terminal 3 tenant key, Rust with the `wasm32-wasip2` target, Node 22.18 or newer, and read-only Cloudflare
tokens (Zone Read, DNS Read, Zone Settings Read).

```sh
npm ci
cargo build --release --target wasm32-wasip2 -p tabir-cf   # the contract component
node cli/bin/tabir.mjs init                                 # config and state folders, example config
# edit ~/.config/tabir/tabir.json, add a dasar.json policy (see contoh/)
# save your tenant key to ~/.config/tabir/penyewa.key (mode 0600)
node cli/bin/tabir.mjs init --t3                            # register, create agents, write grants
node cli/bin/tabir.mjs rahsia meterai <account>             # type the token at the hidden prompt
node cli/bin/tabir.mjs cf zon --agen interaktif
node cli/bin/tabir.mjs log --jam 24                         # every call, as Terminal 3 logged it
```

`init --t3` is safe to run again: it reuses what already exists and rewrites the grants. To give your own agent the same
access, point it at [`kemahiran/tabir/SKILL.md`](kemahiran/tabir/SKILL.md).

## Tests

```sh
bash scripts/gerbang-ujian.sh
```

This is the same gate CI runs on every pull request. It checks Rust formatting and clippy (native and `wasm32-wasip2`),
runs the contract tests, builds the WASM component and checks its header, runs lint, type checks and the Vitest suites of
`cli/`, `pengawal/`, `papan/` and `semak/`, and scans for secrets. It makes no network call and needs no key.

What the tests hold the code to:

- The contract refuses any path outside its allowlist, any malformed zone id, and any purge URL outside an allowlisted zone.
- The CLI refuses `cf purge` unless an agent is named on purpose, and English and Malay message files keep the same keys.
- The guard records a baseline on the first run, flags a DNS-only name that turned proxied, and never retries in a loop.
- The public check refuses a bad name before any contract call, keeps its limits, and never writes the domain to a file or a log.
- A watch never goes past its limits, a wrong key opens nothing, and Stop deletes the domain, its answers and the agent's key.
- The dashboard generator refuses to build if a zone name reaches the page, and it shows whether its call counts match
  Terminal 3's own count.
- Errors that come back from the contract never carry the token, and a token Cloudflare echoes back is redacted.
- The offline demo runs every step with no network and leaves only the dashboard behind.

Live tests against Terminal 3 testnet sit in `ujian/integrasi/` and skip unless `TABIR_INTEGRASI=1` is set, because each
run spends real credits.

## Limitations

- **Testnet only.** The contract and agents run on Terminal 3 testnet. Nothing here has been run on mainnet.
- **Cloudflare only, read only.** No DNS, settings or firewall writes. The one write, a scoped cache purge, is built and
  tested but stays off until the owner seals a separate Cache Purge token.
- **Writes stay outside.** DNS records are still created by a separate deploy tool on the same server, with its own token.
  Tabir watches what that tool changes. It does not replace it yet.
- **Agent balances are not readable.** Terminal 3 has no call that reads another DID's balance, so balances are tracked
  by what was funded. `tabir dana --agen <name>` tops one agent up. When a read is refused for credit, the watcher tops its own
  agent up from the tenant, up to three times in one run, and pauses, with no calls, when the tenant cannot cover it
  (ADR-0010, ADR-0014).
- **Signed usage reports are not used.** Their body format is not documented, so the dashboard counts calls from the
  activity log and checks them against the official daily count.
- **The triage agent is advisory.** `siasat` explains a change and suggests an action. It cannot act, and a person decides.
- **The public check reads public DNS only.** An address outside Cloudflare's ranges is visible, which does not prove it is
  the origin server. A DNS question that got no answer is shown as unknown, not as a missing record.
- **Single tenant.** One Terminal 3 tenant and one config folder. Apart from the public check and the watch, nothing is hosted for others:
  a tenant can read every entry in its own secrets map, so a member's token sealed there would not be private. Other
  people run their own tenant (ADR-0016).

## What Tabir will not do

These rules are part of the design, and every usage number we report follows them:

- No synthetic traffic.
- No loops that exist to spend credits.
- No agent DID without a real operating role.
- No call without an operating purpose.
- No DNS, settings or firewall writes. The only write is a scoped cache purge.

How often the guard runs is set in a config file, with the reason written next to it. The full usage breakdown (agent ×
function × day) is published on the dashboard and in the submission.

## Repository layout

| Folder | What lives there |
| --- | --- |
| `kontrak/` | `tabir-cf`, the Rust → WASM contract |
| `kontrak-semak/` | `tabir-semak`, the contract of the public domain check |
| `semak/` | the service behind the public check and the watch: web form and MCP server |
| `cli/` | `tabir`, the TypeScript command line (Node 22) |
| `pengawal/` | the hourly posture guard and the `siasat` triage prompt |
| `papan/` | the static dashboard generator |
| `kemahiran/tabir/` | an agent skill file that teaches an agent to use `tabir` |
| `contoh/` | example config with no real values |
| `ujian/` | tests and redacted fixtures |
| `demo/` | `run.sh`, the offline walk-through |
| `docs/decisions/` | decision records: why each design choice was made |

Config and state stay outside the repository, in `~/.config/tabir` and `~/.local/state/tabir`. Folder and command names are
Malay, the language the author works in. `--help` in English is the quickest map.

## Licence

[MIT](LICENSE)
