# Build log

One line per working session, newest last. Decisions with lasting effect live in [`docs/decisions/`](decisions/).

- 2026-11-16: repository skeleton: MIT licence, README outline, npm workspaces (`cli`, `pengawal`, `papan`), contract folder `kontrak`, Node 22 pin.
- 2026-11-16: `tabir-cf` contract (Rust to WASM component): `cf-baca` over five allow-listed Cloudflare read paths and `cf-purge-url` limited to policy zones, named errors, 13 native tests with a mock host, single test gate `scripts/gerbang-ujian.sh`, draft ADR 0001.
- 2026-11-16: contract tests pin the allow list to exactly the five documented path shapes (table test over common Cloudflare API segments); adding a path arm without a test change now fails the suite.
- 2026-11-16: `tabir` CLI in TypeScript (no build step, ADR 0002): every command from the design behind one Terminal 3 client interface, SDK pinned to 5.40.0, offline mock from redacted fixtures (`TABIR_OLOK=1`), token sealing that keeps only a SHA-256, `periksa-rahsia` hash scan, English and Malay message files; 27 vitest tests.
- 2026-11-16: posture watcher `pengawal/` on the mock: per-zone DNS baseline and diff (added, removed, changed, proxied flip), `critical` alert when a must-be-grey name turns orange, minimum TLS check on its own schedule, failed runs recorded with no retry and one daily warning after three in a row, `jeda_ms` pacing, example policy `contoh/dasar.json`, ADR 0003; 20 new tests.
- 2026-11-16: `siasat` triage agent: one Claude Code session per detected change with only `tabir cf` read commands and listed files, agent pinned by `TABIR_AGEN_KUNCI`, escaped data blocks, JSON verdict schema, code-side floor for record text that addresses the agent, verdict-to-alert mapping, daily limit with one summary, no retry; skill file `kemahiran/tabir/SKILL.md`, ADR 0004; 25 new tests. A real session on the mock judged an injected TXT record suspicious.
