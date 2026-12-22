# 0028. One agent serves all our own watch tests

- Status: accepted
- Date: 2026-12-22

## Context

ADR-0026 deletes an agent's key when its watch ends. For a visitor that is the
point of Stop. For our own tests it meant a new agent, and 20,000 more
credits, every time somebody tried the page. An agent that exists only because
we ran a test adds to the number of DIDs without anyone having asked for it.

## Decision

- When a test request ends, its agent goes back to where test requests take
  theirs from. The next test uses the same DID, credits and permission.
- `did.json` has one row for each DID, with the reads of all its requests.
- `data.json` still counts every test request under `pantau.ujian`.
- Nothing changes for visitors: Stop deletes their agent's key.

## Consequences

- Two test requests at the same time still need two agents.
- The test agent's key stays on the host between tests. The file holds no
  domain.
