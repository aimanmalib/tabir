# 0001. SDK and contract toolchain

- Status: accepted (confirmed on testnet 2026-11-25)
- Date: 2026-11-16, finalised 2026-11-25

## Context

Tabir has two halves. The `tabir-cf` contract runs inside a Terminal 3 TEE
and holds the only path to the Cloudflare tokens. The CLI, the posture
watcher and the dashboard run on the operator's host and talk to Terminal 3
through its SDK. Terminal 3 ships the SDK for TypeScript only, and contracts
must be Rust compiled to a WASM component.

## Decision

Contract (`kontrak/`):

- Rust stable, target `wasm32-wasip2`, `crate-type = ["cdylib", "rlib"]`.
  The cdylib output is the component that gets registered. The rlib keeps the
  validation and request logic testable on the host, against a mock of the
  four host calls (`hos::Hos`).
- `wit-bindgen` 0.49 (Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT),
  `serde` and `serde_json` (MIT OR Apache-2.0).
- Host WIT packages `host:interfaces@2.1.0` and `host:tenant@2.0.0`, vendored
  under `kontrak/wit/deps/` from Terminal 3's reference contract
  `Terminal-3/z-tenant-flight` (MIT, commit `597ef2c`). The written walkthrough
  shows `@2.2.0`, but the vendored package explains that it is held at
  `@2.1.0` so existing contracts keep linking; the reference contract imports
  `@2.1.0`, so we do too.
- The world imports `tenant-context`, `logging`, `kv-store` and `http` only.
  Imports are the contract's whole capability set, so nothing else is linked.
- Bindings are generated only for `wasm32`; native builds compile the plain
  logic.
- The built component also imports the `wasi:cli`, `wasi:io` and
  `wasi:clocks` interfaces that the Rust standard library pulls in. The
  reference contract built with the same toolchain imports exactly the same
  set, so the testnet world is expected to provide them; registration will
  confirm it.

SDK (`cli/`, `pengawal/`, `papan/`):

- `@terminal3/t3n-sdk` (MIT), pinned to an exact version with no range. The
  CLI pins 5.40.0, the version current when it was first written (the
  docs were last checked against 5.32.0 and testnet `testnet-v1.0.12`).
  The first testnet integration run (2026-11-25) passed on 5.40.0: tenant
  session, organisation, contract registration, maps, `createAgent`,
  `fundAgent`, `updateMemberDelegation`, agent `invoke()` and
  `getActivityLog`. 5.40.0 is the pinned version.
- The trust anchor always comes from `fetchTrustedManifest("testnet")`.
  `unsafe_trust_server` is never used; a test greps for it.

## Contract interface

- `cf-baca {akaun, laluan, query?, peranan?}`: GET one of five allow-listed
  paths (`zones`, `zones/{id}`, `zones/{id}/dns_records`,
  `zones/{id}/settings`, `zones/{id}/settings/{nama}`), query keys `page`,
  `per_page` (at most 100), `name`, `type`. Token from `z:<tid>:secrets` key
  `cf_<akaun>`.
- `cf-purge-url {akaun, zon_id, url[], peranan?}`: the zone must be a key of
  the tenant's policy `z:<tid>:dasar` / `purge_zon` (`{"<zone id>": "<zone
  name>"}`); 1 to 30 `https://` URLs whose host is the zone or a subdomain,
  no user info, no port. Token from `cf_purge_<akaun>`.
- Errors are `"<code>: <detail>"` with a stable snake_case code. No error,
  log line or output carries a token or an upstream body; tests assert it.
- The node lifts `custom` off a successful response into the activity-log
  entry and returns the rest; `denied` and `error` entries carry no labels.
- `peranan` is the role label the caller declares for the audit entry. It is
  a convenience label only: the activity log's host-stamped `actor` DID is the
  authoritative identity, and the grant on that DID decides which functions
  run.

## Consequences

- Moving to `host:interfaces@2.2.0` later means a new vendored folder, a
  `world.wit` bump and a new contract version, registered as a new contract.
- SDK minor releases have broken callers before (5.22.0 removed the old agent
  auth names), so upgrades go through this record and the integration tests.
- Registered on testnet: `tabir-cf` version 0.1.0, built from this crate
  with the toolchain above. The testnet world provided every import the
  component declares; registration and the first calls succeeded unchanged.
- How agents call the contract is recorded in
  [0006](0006-org-agents-call-through-invoke.md).
