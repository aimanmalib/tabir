#!/usr/bin/env python3
"""Capture the live dashboard for the demo film (needs Python Playwright with Chromium).

Saves 1920 x 1080 frames at device scale 2 (3840 x 2160 PNG), light and dark, into <folder>:
  - hero[-dark].png      the first viewport (the pixel world of the agents);
  - <section>[-dark].png each section named below, scrolled to the top of the frame.
The dashboard never shows zone names (its leak guard refuses them), so frames need no masking.
Fails if a section is missing or the page scrolls sideways.
Usage: scripts/tangkap-video.py <dashboard url> <folder>. Not part of the CI gate.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

# Frame name -> CSS selector on the dashboard page.
BAHAGIAN = {
    "angka": "#angka",
    "ejen": "section.bahagian:has(h2:text-is('Agents'))",
    "kaedah": "section.kaedah",
    "aliran": "[data-rajah='aliran']",
}
LEBAR = """() => document.documentElement.scrollWidth <= document.documentElement.clientWidth"""


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__.strip().splitlines()[-1], file=sys.stderr)
        return 2
    url, keluar = sys.argv[1], Path(sys.argv[2])
    keluar.mkdir(parents=True, exist_ok=True)
    salah = []
    with sync_playwright() as p:
        pelayar = p.chromium.launch()
        for tema in ("light", "dark"):
            akhiran = "" if tema == "light" else "-dark"
            ctx = pelayar.new_context(color_scheme=tema, viewport={"width": 1920, "height": 1080},
                                      device_scale_factor=2, reduced_motion="no-preference")
            pg = ctx.new_page()
            pg.set_default_timeout(90_000)
            pg.goto(url, wait_until="networkidle")
            pg.wait_for_timeout(1500)
            if not pg.evaluate(LEBAR):
                salah.append(f"{tema}: page scrolls sideways")
            pg.screenshot(path=str(keluar / f"hero{akhiran}.png"))
            for nama, pilih in BAHAGIAN.items():
                el = pg.locator(pilih).first
                if el.count() == 0:
                    salah.append(f"{tema}: section {nama} missing")
                    continue
                pg.evaluate("(y) => window.scrollTo(0, y)", el.evaluate("e => e.getBoundingClientRect().top + window.scrollY - 48"))
                pg.wait_for_timeout(400)
                pg.screenshot(path=str(keluar / f"{nama}{akhiran}.png"))
            ctx.close()
        pelayar.close()
    for s in salah:
        print("FAIL", s)
    print("ok" if not salah else f"{len(salah)} problem(s)")
    return 1 if salah else 0


if __name__ == "__main__":
    sys.exit(main())
