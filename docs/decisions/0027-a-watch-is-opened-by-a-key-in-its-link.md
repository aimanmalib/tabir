# 0027. A watch is opened by a key in its link

- Status: accepted
- Date: 2026-12-22

## Context

ADR-0026 gives each watched domain an agent, but says nothing about how the
person who asked gets back to the answers. There are no accounts, and the
domain must not end up in an address, a log or a search result.

## Decision

- The public service makes a random 128-bit key for each request and returns
  it once. The link is `/check/watch/#<key>`. Browsers do not send the part
  after `#`, so no server or proxy log has it. The page sends the key in a
  POST body.
- Files are named by the key's SHA-256. The key itself is not stored on the
  server.
- One address, `POST /check/watch/api`, takes three actions: ask, read, stop.
  A key of the wrong shape, one never given out and one whose watch ended all
  get the same 404.
- Stop deletes the domain and its result in that request and leaves a mark.
  The engine deletes the agent's key at its next run. The page says so. An
  answer that arrives after Stop is not written.
- Anyone with the link can read and stop the watch. The page says that too.
- An address can ask three times a day, counted with the hash that changes
  daily, and a stopped request still counts. A browser holds one watch at a
  time: it remembers the key, not the domain, so that the check page can lead
  back to it.
- The public container gets no new mount and no new key. It writes to the
  folder it already has, and the config it receives carries only the switch
  and the two limits of the watch.
- `pantau.papar` shows the watch on the pages and is off until the service
  answers. `pantau.aktif` turns new requests off; pages already given out
  still open and can still be stopped.

## Consequences

- A lost link cannot be recovered. That watch ends by itself after 30 days.
- A key stays in the browser's history until the visitor clears it. After
  Stop it opens nothing.
- Clearing the browser's storage allows a second watch from the same browser.
  The limit per address and the ceiling of 40 still hold.

## Rollback

Set `pantau.papar` to false and rebuild the pages. The check, the engine and
the watcher do not depend on it.
