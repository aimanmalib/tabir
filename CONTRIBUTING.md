# Contributing

Thanks for helping. Tabir stands between AI agents and Cloudflare accounts, so changes to what an agent may read, which
grant it holds, or how a token is sealed get extra scrutiny.

## Set up

Node.js 22.18 or newer (see `.nvmrc`) and a Rust toolchain with the `wasm32-wasip2` target for the contract.

```sh
bash demo/run.sh               # offline walk-through: mock Terminal 3 and Cloudflare, no install, no keys
npm ci
bash scripts/gerbang-ujian.sh  # contract fmt, clippy, tests and WASM build; lint, type check, unit tests; secret scan
```

The live Terminal 3 checks in `ujian/integrasi/` spend testnet credits, so they run only with `TABIR_INTEGRASI=1` and a
tenant of your own. CI never runs them.

## Before you open a pull request

- Run `bash scripts/gerbang-ujian.sh`; CI runs the same script and the offline demo.
- The contract reads only the paths in its allowlist (`kontrak/src`). A new path, query parameter or function needs a
  test that fails without your change and a decision record in `docs/decisions/`.
- Tabir never writes DNS, zone settings or firewall rules. The only write is the scoped cache purge, and pull requests
  that add another write are declined.
- Fixtures use fake zones under `example.test` and documentation IP ranges. Never paste real zone names, IP addresses,
  DNS record content or tokens into an issue, a fixture or a screenshot.
- User-facing text goes in `cli/bahasa/` and `papan/bahasa/`, in English and Malay with the same keys.
- One topic per pull request; describe how you tested it.

## Reporting security issues

Please don't open a public issue. Use
[private vulnerability reporting](https://github.com/aimanmalib/tabir/security/advisories/new). See
[SECURITY.md](SECURITY.md).

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE) and that you follow the
[Code of Conduct](CODE_OF_CONDUCT.md).
