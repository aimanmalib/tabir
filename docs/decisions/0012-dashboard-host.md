# 0012. Serve the dashboard from a small static container

- Status: accepted
- Date: 2026-12-17

## Context

The dashboard needs a public address that judges and members can open
without cloning the repository. The repository stays private until the
submission, so a static page host tied to it is out. The machine that runs
the watcher already runs a Traefik reverse proxy for other sites, and
`papan/jana.js` already writes a finished folder (ADR-0011).

## Decision

- `deploy/compose.yaml` runs one container, `tabir-papan`: a pinned
  `nginx` Alpine image, read-only file system, a quarter of a CPU and
  48 MB of memory. It mounts the output folder read-only as a folder, so
  each rebuild is served at once with no restart.
- `deploy/deploy.sh` builds the pages, starts the container, installs a
  Traefik file-provider route from `deploy/traefik.yaml.templat` and checks
  the public address (every page 200, no sample banner), retrying for up to
  two minutes while the route loads and the certificate is issued. It
  refuses to start while the address does not resolve, because one name
  without DNS on a router stops certificates for every name on it.
  `--status`, `--jana` (rebuild only) and `--undur` (remove container and
  route) cover the rest.
- Host values (address, output folder, proxy network and container, Node
  path) live in `deploy/hos.env`, which is not tracked; the tracked
  `deploy/hos.env.contoh` shows the shape.
- An hourly job runs `deploy/deploy.sh --jana` under `flock`. Building the
  page reads usage reports and the activity log; it makes no `cf-baca` call.
- Pages and `data.json` are sent with `Cache-Control: no-cache`; the share
  image and icon may be cached for an hour.
- The content security policy allows `'self'` and inline style and script
  (the page inlines its CSS and two short scripts for the light and dark
  switch) and nothing from other hosts.

## Consequences

- The dashboard is at most an hour behind the watcher.
- Moving the page to external files would let the policy drop
  `'unsafe-inline'`.

## Rollback

`deploy/deploy.sh --undur` removes the container and the route; the built
pages stay on disk. Removing the hourly job stops the rebuilds.
