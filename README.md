<p align="center"><img src="brand/logo-512.png" width="112" height="112" alt="Tabir"></p>

<h1 align="center">Tabir</h1>

<p align="center"><img src="https://img.shields.io/badge/licence-MIT-181818" alt="MIT licence"> <img src="https://img.shields.io/badge/runs%20on-Terminal%203%20TEE-ff2f00" alt="Runs on Terminal 3 TEE"> <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.18-181818" alt="Node 22.18 or newer"></p>

<p align="center"><b>Cloudflare for AI agents, with the token sealed in a Terminal 3 contract.</b> · <i>Cloudflare untuk ejen AI, dengan token dimeterai dalam kontrak Terminal 3.</i><br>
<a href="https://youtu.be/gqc1GM8CotM"><b>▶︎ Demo video, 75 s</b></a> · <a href="https://tabir.sasateguh.com/">Live dashboard</a> · <a href="#judges-in-2-minutes">Judges in 2 minutes</a> · <a href="#try-it-offline">Offline demo</a> · <a href="#limitations">Limitations</a> · <a href="README.ms.md">Bahasa Melayu</a><br>
Built in Malaysia by <a href="https://aimanmalib.com">Aiman Malib</a> · <a href="https://github.com/sasateguh">Sasa Teguh</a></p>

On 21 December 2026 at 07:42 UTC the live dashboard showed 10,130 testnet contract calls from 3 agent DIDs and 412,000 credits moved to the watcher's agent, across 85 Cloudflare zones in 2 sealed accounts.

<p align="center"><img src="docs/images/screenshot-desktop.png" width="640" alt="Tabir live dashboard on desktop, 21 December 2026"> <img src="docs/images/screenshot-mobile.png" width="180" alt="Tabir live dashboard on iPhone, 21 December 2026"></p>

<p align="center"><i>The live dashboard on 21 December 2026. It shows counts only, never zone names.</i></p>

<details><summary>Dark theme</summary>

<p align="center"><img src="docs/images/screenshot-desktop-dark.png" width="640" alt="Tabir dashboard on desktop, dark theme"> <img src="docs/images/screenshot-mobile-dark.png" width="180" alt="Tabir dashboard on iPhone, dark theme"></p>

</details>

**Tabir lets AI agents read Cloudflare without ever holding a Cloudflare token.** The token is sealed inside a Terminal 3
TEE contract. Each agent has its own DID and can only call the functions its grant allows.

## Judges in 2 minutes

1. **Open the [live dashboard](https://tabir.sasateguh.com/).** It is rebuilt every hour from Terminal 3:
   the org, tenant and four agent DIDs, calls per agent per day, refused calls, tenant credit and the newest activity-log
   `seq_no`. Its call count is checked against Terminal 3's own daily count, and the page says whether they match.
2. **Run the offline demo** (below). One command, no install, no keys. It shows an agent's purge attempt being refused.
3. **Read the contract.** [`kontrak/src/fungsi.rs`](kontrak/src/fungsi.rs) holds the path allowlist; the token never leaves the TEE.
4. **Read the rules we keep.** [What Tabir will not do](#what-tabir-will-not-do) and [Limitations](#limitations), including
   why the watcher pauses itself when credit runs low.

Built for the **Terminal 3 Build+Scale Agent Micro Grant** (DoraHacks, November to December 2026). The first commit of this
repository is `eea2000`. Everything after it was written for this event.

## Traction

From the [live dashboard](https://tabir.sasateguh.com/) at 2026-12-21 07:42 UTC. It is rebuilt every hour from the Terminal 3
activity log. Every call is real ops work on the operator's own zones; nothing runs to raise a count.

| Agent | DID | Calls, last 14 days | Estimated credits | Credits moved |
|---|---|---:|---:|---:|
| watcher | `did:t3n:01f1be…08d4` | 10,114 | 414,674 | 412,000 in 58 top-ups |
| triage | `did:t3n:928e82…4640` | 12 | 492 | not recorded |
| interactive | `did:t3n:d520b3…779c` | 4 | 164 | not recorded |
| deploy | `did:t3n:23af86…e2aa` | 0 | 0 | not recorded |

Estimated credits = calls × 41, the cost of one read measured on 17 December. Credits moved = the top-ups the watcher's run
log records.

- **Calls per day:** 118 on 17 Dec, 4,378 on 18 Dec, 2,464 on 19 Dec, 2,465 on 20 Dec, and 705 on 21 Dec by 07:42 UTC.
- **Why the chart starts on 17 December:** the watcher went live that day. Until 18 December it paused itself 29 times
  instead of calling; while it waited, the tenant held at most 12,307 credits.
- **Refused calls, 91 in all.** 30: the agent ran out of credit mid-run, was topped up, and the retry went through.
  56: 28 early runs were refused twice. On 18 December, 27 of them were refused once with an empty agent and once more
  when the 4,000-credit top-up ran out after 98 reads. The first run, on 17 December, retried in the same second as its
  top-up. 18 December is higher for the same reason: those 27 runs were tried again every 15 minutes until the top-up was
  raised to 10,000 credits ([ADR-0014](docs/decisions/0014-watcher-tops-up-more-than-once.md)).
  5: not matched to a watcher top-up (the activity log does not say why a call was refused).
- **Pace:** DNS once an hour and zone settings every 6 hours, about 100 reads an hour (2,464 and 2,465 calls on 19 and
  20 December). That stays under the rate limit measured on 17 December, about 14 reads in 30 seconds
  ([ADR-0010](docs/decisions/0010-watcher-tops-up-its-agent.md)).
- **Count check:** the dashboard's count equals Terminal 3's own daily count, 9,425 and 9,425 for 8 to 20 December.
- **Changes caught:** 7 across 85 zones in 2 accounts. 4 were expected and 3 went to the operator for review.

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
injection could then read or change DNS for every business those accounts serve. So today the agents get no token at all,
and nobody checks the written posture rules (which names stay DNS-only, which are proxied, minimum TLS 1.2) between manual
reviews.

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
- Four agent DIDs (`pengawal`, `siasat`, `interaktif`, `deploy`) each get the smallest grant they need. The guard cannot
  purge. Only `deploy` may ever purge, and only once a purge token exists.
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
| Tenant setup: register the contract, create the four agents, write grants with `updateMemberDelegation` | [`cli/src/t3n-sedia.ts`](cli/src/t3n-sedia.ts), [`cli/src/sedia.ts`](cli/src/sedia.ts) |
| Sealing a token into the contract's secret map | [`cli/src/rahsia.ts`](cli/src/rahsia.ts) |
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
`cli/`, `pengawal/` and `papan/`, and scans for secrets. It makes no network call and needs no key.

What the tests hold the code to:

- The contract refuses any path outside its allowlist, any malformed zone id, and any purge URL outside an allowlisted zone.
- The CLI refuses `cf purge` unless an agent is named on purpose, and English and Malay message files keep the same keys.
- The guard records a baseline on the first run, flags a DNS-only name that turned proxied, and never retries in a loop.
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
- **Agent balances are not readable.** Terminal 3 has no call that reads another DID's balance, so balances are tracked
  by what was funded. `tabir dana --agen <name>` tops one agent up. When a read is refused for credit, the watcher tops its own
  agent up from the tenant, up to three times in one run, and pauses, with no calls, when the tenant cannot cover it
  (ADR-0010, ADR-0014).
- **Signed usage reports are not used.** Their body format is not documented, so the dashboard counts calls from the
  activity log and checks them against the official daily count.
- **The triage agent is advisory.** `siasat` explains a change and suggests an action. It cannot act, and a person decides.
- **Single tenant.** One Terminal 3 tenant and one config folder. There is no hosted service and no multi-user setup:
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
