# 0025. The public check is also an MCP server

- Status: accepted
- Date: 2026-12-22

## Context

The public domain check (ADR-0023, ADR-0024) answers a person at a form. The
people Tabir is for run agents, and an agent should be able to ask the same
question without someone writing a client for `/check/api` first. MCP is the
protocol such agents already speak.

## Decision

- `POST /check/mcp` in the same service is an MCP server over Streamable HTTP
  with one read-only tool, `check_domain`. There is no key and no account, as
  on the form.
- Both addresses call one function, `semakSatu`. The queue, the limits, the off
  switch, the counts, the test mark and the log line are the same code, so
  one visitor's checks add up whichever way they arrive. No second agent, grant
  or contract was added.
- It has no sessions and opens no stream. Each request gets a new server
  object that is dropped after the answer; `GET` and `DELETE` get 405. The
  current protocol and the 2025 one are both served.
- The official SDK does the protocol: `@modelcontextprotocol/server`, pinned.
  Its logger is replaced with one that writes nothing, because its messages may
  quote what was sent.
- A refused check is a tool result marked as an error, with the sentence the
  form shows. The tool's own texts are in `cli/bahasa`. They are sent in
  English, since the reader is a program.
- An MCP message is longer than a form post, so it has its own size limit,
  `semak.servis.had_bait_mcp`.
- The check page shows how to connect only when `semak.mcp_papar` is true. It
  stays false until the deployed service answers at that address.

## Consequences

- Agents that reach us through one hosted service share its address, and with
  it the hourly limit of one visitor.
- A page in a browser on another site cannot call it: the service answers no
  cross-origin preflight. Agents and desktop clients are not affected.
- Importing the SDK added about 29 MB of memory to a process when measured on
  2026-12-22. The container's limit is 192 MB.

## Rollback

Set `semak.mcp_papar` to false and remove `/check/mcp` from
`deploy/traefik-semak.yaml.templat`, then run `deploy/semak.sh`. The form is
not affected.
