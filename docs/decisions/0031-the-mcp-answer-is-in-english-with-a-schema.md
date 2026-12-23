# 0031. The MCP answer is in English, with a schema

- Status: accepted
- Date: 2026-12-23

## Context

`check_domain` (ADR-0025) passed the contract's answer on as it was, with
Malay keys such as `wujud` and `alamat`. The tool's description carried a
glossary for them. An agent that finds the tool in a public list has no other
source for those words, and it could not know the shape of an answer before
making a call.

## Decision

- The MCP door translates keys and states to English in one file,
  `semak/src/jawapan-mcp.ts`. `/check/api`, which the check page reads, keeps
  the contract's keys.
- The contract is not changed. The agent's grant names a contract version, so
  a new version would need a new grant (ADR-0023).
- The tool declares an `outputSchema`. The server and the official client both
  check each answer against it. The text part of an answer is the same JSON.
- A state the service does not know becomes `unknown`. Parts the contract left
  out are left out.

## Consequences

- A client written against the Malay keys has to change. Until 2026-12-23 the
  log held no visitor's check, so none is known.
- A new field in the contract's answer reaches agents only after it is added
  to that file and to the schema.

## Rollback

Return `h.jawapan` from the tool in `semak/src/mcp.ts` without the schema, put
the glossary back into `mcp.perihal`, and run `deploy/semak.sh`.
