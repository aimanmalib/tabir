# 0013. A pixel world on a canvas as the dashboard hero

- Status: accepted
- Date: 2026-12-18

## Context

The first dashboard hero was a CSS drawing: agent names on the left, a pleated
curtain with a seal, Cloudflare on the right. Review of the entry found the page
read as an operations panel with no image, canvas or video, and asked for a
world with characters: the four agents as people around the sealed contract.
The dashboard is a static page with no third party requests, and it must not
publish a zone name.

## Decision

The hero is a `<canvas>` drawn by a small inlined script (`papan/src/dunia.js`).
The generator passes it counts only, in a `data-dunia` attribute: each agent's
role and calls in the window, the number of zones, and refused calls. Agents
with calls walk to the curtain as often as their real share of calls; a refused
call bounces back at the logged rate; agents with no calls stay seated. Colours
are read from the page's custom properties, so both themes work, and the scene
redraws when the theme changes. The animation pauses off screen and in a hidden
tab, and draws one still frame under `prefers-reduced-motion`. The canvas has
`role="img"` with a text label, and the caption lists the same numbers as text.

The page also gains a "Try tabir" section with the offline demo command, five
questions in `<details>`, and a video section that appears only when
`papan.video.url` (https) is set in the config.

## Consequences

- The page has a real media element without any image request.
- No blur or backdrop filter is used, so the WebKit crash on animated blur does
  not apply.
- The script reads no network and no storage; it cannot leak more than the
  counts already in `data.json`.
- Undo: drop the canvas figure from `papan/src/halaman.ts`; the caption and the
  rest of the page stand on their own.
