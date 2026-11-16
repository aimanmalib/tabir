# 0002. The CLI runs its TypeScript sources directly

- Status: accepted
- Date: 2026-11-16

## Context

`tabir` runs from cron, from an operator's shell and from agent sessions.
A build step would mean a `dist/` folder that can drift from the source,
and one more thing to forget after a pull.

## Decision

- `cli/bin/tabir.mjs` imports `cli/src/main.ts`. Node 22.18 and later strip
  TypeScript types natively, so there is no build step and no emitted
  JavaScript.
- The sources therefore use only erasable syntax (`erasableSyntaxOnly`): no
  enums, no parameter properties, explicit `.ts` import extensions.
- `tsc --noEmit` type-checks every workspace; `typescript` is pinned to
  6.0.3, the newest release inside the range `typescript-eslint` supports.
- All Terminal 3 calls go through one interface, `T3Klien`
  (`cli/src/klien.ts`). The SDK implementation (`t3n.ts`) is loaded only
  when needed; `TABIR_OLOK=1` swaps in a mock that answers from redacted
  fixtures (`ujian/fikstur/olok/`), so tests and the demo never touch the
  network.
- Messages live in `cli/bahasa/{en,ms}.json` with identical keys; defaults
  in `cli/lalai.json`, owner values in `~/.config/tabir/tabir.json`.

## Consequences

- Node older than 22.18 cannot run the CLI. Cron lines use an absolute path
  to a Node 22 binary.
- Moving to a build step later only changes `bin/tabir.mjs` and adds an
  `npm run build`; the source rules above already allow it.
