#!/usr/bin/env python3
"""Retake the README screenshots of the dashboard (needs Python Playwright with Chromium and WebKit).

The page is the offline demo (run `bash demo/run.sh` first; it writes demo/keluaran/index.html), or the live
dashboard when the argument is an https URL. This script then saves, light and dark:
  - docs/images/screenshot-desktop[-dark].png  Chromium, 1440 x 900 viewport;
  - docs/images/screenshot-mobile[-dark].png   WebKit iPhone 13 viewport.
It fails if the header brand mark is missing or the page scrolls sideways.
Usage: scripts/tangkap-readme.py [page file or https URL]. Not part of the CI gate.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

AKAR = Path(__file__).resolve().parent.parent
ARG = sys.argv[1] if len(sys.argv) > 1 else str(AKAR / "demo" / "keluaran" / "index.html")
URL = ARG if ARG.startswith("https://") else None
HALAMAN = None if URL else Path(ARG)
KELUAR = AKAR / "docs" / "images"
SEMAK = """() => {
  const tanda = document.querySelector('.kepala .tanda');
  const r = tanda ? tanda.getBoundingClientRect() : null;
  return {tanda: !!r && r.width > 0 && r.height > 0,
          lebar: document.documentElement.scrollWidth <= document.documentElement.clientWidth};
}"""


def main() -> int:
    if HALAMAN and not HALAMAN.is_file():
        print(f"missing {HALAMAN}; run bash demo/run.sh first", file=sys.stderr)
        return 2
    salah = []
    with sync_playwright() as p:
        sasaran = [("desktop", p.chromium, {"viewport": {"width": 1440, "height": 900}}),
                   ("mobile", p.webkit, dict(p.devices["iPhone 13"]))]
        for nama, enjin, pilihan in sasaran:
            pelayar = enjin.launch()
            for tema in ("light", "dark"):
                ctx = pelayar.new_context(color_scheme=tema, **pilihan)
                pg = ctx.new_page()
                pg.goto(URL or HALAMAN.as_uri())
                # goto waits for "load". "networkidle" may never come in Chromium although every request has finished.
                pg.wait_for_timeout(2000)
                hasil = pg.evaluate(SEMAK)
                for k, v in hasil.items():
                    if not v:
                        salah.append(f"{nama} {tema}: {k}")
                akhiran = "" if tema == "light" else "-dark"
                pg.screenshot(path=str(KELUAR / f"screenshot-{nama}{akhiran}.png"))
                ctx.close()
            pelayar.close()
    for s in salah:
        print("FAIL", s)
    print("ok" if not salah else f"{len(salah)} problem(s)")
    return 1 if salah else 0


if __name__ == "__main__":
    sys.exit(main())
