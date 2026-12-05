# Tabir

**Tabir lets AI agents read Cloudflare without ever holding a Cloudflare token.** The token is sealed inside a Terminal 3
TEE contract. Each agent has its own DID and can only call the functions its grant allows.

> **Status: under construction.** This README is an outline. The offline demo below runs today; setup steps for your own
> tenant, screenshots and the public dashboard arrive as each part is finished.

Built for the **Terminal 3 Build+Scale Agent Micro Grant** (DoraHacks, November to December 2026). The first commit of this
repository is `eea2000`. Everything after it was written for this event.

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

Tabir closes that gap without giving the agents a secret:

- A Rust contract, `tabir-cf`, runs in the Terminal 3 TEE. It exposes two functions: `cf-baca` (read-only GET, path
  allowlist written in code) and `cf-purge-url` (purge up to 30 URLs, only in allowlisted zones).
- The owner seals read-only Cloudflare tokens into the contract's secret map. The agents, the host and the developer who
  built this never see them.
- Four agent DIDs (`pengawal`, `siasat`, `interaktif`, `deploy`) each get the smallest grant they need.
- An hourly posture guard compares every visible zone against a baseline and the written policy. A triage agent explains
  each change it finds.
- A bilingual (English and Bahasa Melayu) dashboard on GitHub Pages shows aggregate usage. It never shows zone names.

## What Tabir will not do

These rules are part of the design, and every usage number we report follows them:

- No synthetic traffic.
- No loops that exist to spend credits.
- No agent DID without a real operating role.
- No call without an operating purpose.
- No DNS, settings or firewall writes. The only write is a scoped cache purge.

The purge function is built and tested, but it stays off until the owner seals a separate Cache Purge token for an account.
Until then, `tabir cf purge` reaches Terminal 3, which answers that no purge token is sealed, and the command says so.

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

Config and state stay outside the repository, in `~/.config/tabir` and `~/.local/state/tabir`.

## Use of AI

Claude Code (Anthropic) wrote most of the code and documentation in this repository, working from a product brief the
author wrote and approved. The author decides the scope, owns the Cloudflare accounts and the Terminal 3 tenant, and seals
every token by hand. No AI session has seen a token. In daily operation the `siasat` agent is a non-interactive Claude
session that can only run read-only `tabir` commands.

## Licence

[MIT](LICENSE)
