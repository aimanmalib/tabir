# 0017. A large share card and post media served from the dashboard folder

- Status: accepted
- Date: 2026-12-21

## Context

Links to the dashboard showed a small square card: `og:image` was the 512 px
logo and `twitter:card` was `summary`. In a feed that reads as an icon, not
as the product. Separately, the post APIs we use for the launch video take a
public https URL for the media file, not an upload, and the video only lived
on the build host.

## Decision

- `brand/og-1200x630.png` is a 1200 x 630 card drawn once by
  `scripts/tangkap-kad.py` from the offline demo: the pixel world, the brand
  mark and two lines from `papan/bahasa/en.json` (`kad.tajuk`, `kad.sub`). It
  carries no number, because social sites cache a card for weeks and a count
  on it would go stale. The generator publishes it as `kad.png`, reads its
  size from the PNG header, and sets `og:image`, `og:image:width`,
  `og:image:height`, `twitter:image` and `twitter:card summary_large_image`.
  `og.png` (the square logo) stays as the touch icon.
- `deploy/deploy.sh --jana` copies the file named by `TABIR_PAPAN_MEDIA`
  (host file, not tracked) into the folder as `reel.mp4` after a good build.
  It is not linked from the pages. With the variable unset the copy is
  removed, so undoing is one line in the host file and one rebuild.
- The clip of one domain check, recorded by `scripts/rakam-semak.py`, is
  served the same way: `TABIR_PAPAN_MEDIA_SEMAK` as `check.mp4` (9:16) and
  `TABIR_PAPAN_MEDIA_SEMAK_4X5` as `check-4x5.mp4` (4:5). Added 2026-12-22.
  `TABIR_PAPAN_MEDIA_SEMAK_KULIT` is the cover of the 9:16 clip, `check.jpg`.
  `TABIR_PAPAN_MEDIA_PANTAU` is a picture of a watch page, `pantau.jpg`.

## Consequences

- One small video file sits behind the same static server. It is served
  whole, not streamed; a large or frequently changed video belongs on a video
  host instead.
- Changing the card means running the script again and committing the PNG;
  the test fails if it is not 1200 x 630 or is over 300 KB.
