# 0011. The live dashboard folder: data.json, a share card, and no empty page

- Status: accepted
- Date: 2026-12-17

## Context

The dashboard is about to be served from its own address and shared in
posts and chats. A link preview needs an absolute share image, a title, a
card type and a real icon, and robots.txt must not keep preview bots out.
Readers who want the numbers without the page need them in a plain file.
The page also has to say who is behind the calls: the organisation, the
tenant and the agents. The first live runs stopped part-way for credit, so
no run had finished, and the zone count showed as not available although
every one of those runs had listed all the zones.

## Decision

- `node papan/jana.js` writes one folder: `index.html`, `ms/index.html`,
  `data.json` (the counts the page is drawn from, checked for zone names,
  hosts and IPs like the pages), `favicon.svg` and `og.png` from `brand/`,
  and a `robots.txt` that allows every bot.
- Files are first written to a scratch folder inside the output folder and
  then renamed into place one by one, pages last. Each file is replaced
  whole, and the output folder keeps its identity, so a server that mounts
  it sees the new files.
- `papan.url_awam` (config, empty by default) is the public address. When
  set, the pages carry an absolute `og:image` and `og:url`. That one
  address is left out of the zone-name check on the finished page, because
  it may sit in a watched zone by the owner's choice; anything else that
  names a zone still stops the build.
- The page lists the organisation and tenant DIDs (from the setup record)
  above the agents, the tenant credit balance from the newest watcher run
  that read it, the measured cost of one read (`papan.kos_baca`, with the
  day it was measured; ADR-0010), and the sequence number of the newest
  agent call in the activity log, so a member of the organisation can find
  it with `tabir log`.
- A page that is not the sample must have at least one agent and an
  activity log. Without them the build fails with a message and writes
  nothing, instead of publishing an empty live page.
- The zone count comes from the newest run that listed zones, whatever its
  status. A run lists every zone before it reads any.

## Consequences

- The share image is the 512 px brand mark (`twitter:card` `summary`).
- The cost per read is a measured figure kept in config; it changes only
  when someone measures again and edits it.

## Rollback

Leave `papan.url_awam` empty to drop the share image. Removing
`semakAdaData` from `papan/src/jana.ts` lets an empty page build again.
