# Build log

One line per working session, newest last. Decisions with lasting effect live in [`docs/decisions/`](decisions/).

- 2026-11-16: repository skeleton: MIT licence, README outline, npm workspaces (`cli`, `pengawal`, `papan`), contract folder `kontrak`, Node 22 pin.
- 2026-11-16: `tabir-cf` contract (Rust to WASM component): `cf-baca` over five allow-listed Cloudflare read paths and `cf-purge-url` limited to policy zones, named errors, 13 native tests with a mock host, single test gate `scripts/gerbang-ujian.sh`, draft ADR 0001.
- 2026-11-16: contract tests pin the allow list to exactly the five documented path shapes (table test over common Cloudflare API segments); adding a path arm without a test change now fails the suite.
