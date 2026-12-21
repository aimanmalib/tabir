#!/usr/bin/env python3
"""Draw the large share card brand/og-1200x630.png from the offline demo dashboard (needs Python Playwright + Chromium).

Run `bash demo/run.sh` first; it writes demo/keluaran/index.html. This script opens that page at 1200 x 630, keeps the
live pixel world (the canvas and its script keep running), the brand mark and the card lines `kad.tajuk` / `kad.sub`
from papan/bahasa/en.json, and drops everything else. The card carries no number: social sites cache it for weeks, so
a count on it would go stale. It fails if the result is not 1200 x 630, is over 300 KB, or shows a digit (the name "Terminal 3" aside).
Usage: scripts/tangkap-kad.py [page] [out.png]. Not part of the CI gate.
"""
import json
import struct
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

AKAR = Path(__file__).resolve().parent.parent
HALAMAN = Path(sys.argv[1]) if len(sys.argv) > 1 else AKAR / "demo" / "keluaran" / "index.html"
KELUAR = Path(sys.argv[2]) if len(sys.argv) > 2 else AKAR / "brand" / "og-1200x630.png"
LEBAR, TINGGI, HAD = 1200, 630, 300 * 1024

GAYA = """
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { margin: 0; background: var(--kertas); }
.kad { margin: 0; max-width: none; box-sizing: border-box; width: 1200px; height: 630px; padding: 56px 64px 56px; display: grid;
  grid-template-columns: 1fr 576px; grid-template-rows: auto 1fr; column-gap: 48px; }
.kad .jenama { grid-column: 1 / -1; font-size: 2.1rem; gap: .9rem; margin: 0; color: var(--dakwat); }
.kad .jenama svg { width: 3.4rem; height: 3.4rem; }
.kad .kata { align-self: center; }
.kad h1 { font: 600 3.1rem/1.08 var(--serif); letter-spacing: -.015em; margin: 0 0 24px; color: var(--dakwat); }
.kad p { font: 1.3rem/1.45 var(--sans); color: var(--kelabu); margin: 0; max-width: 30ch; }
.kad .dunia { margin: 0; align-self: center; background: var(--lapik); padding: 0; }
.kad canvas { display: block; width: 576px; height: 312px; image-rendering: pixelated; }
"""

SUSUN = """([tajuk, sub, gaya]) => {
  const kanvas = document.getElementById('dunia');
  const jenama = document.querySelector('.kepala .jenama');
  if (!kanvas || !jenama) return 'missing canvas or brand mark';
  const kad = document.createElement('main'); kad.className = 'kad';
  const j = jenama.cloneNode(true);
  const kata = document.createElement('div'); kata.className = 'kata';
  const h = document.createElement('h1'); h.textContent = tajuk;
  const p = document.createElement('p'); p.textContent = sub;
  kata.append(h, p);
  const fig = document.createElement('figure'); fig.className = 'dunia';
  fig.append(kanvas);  // moved, not copied: the running animation keeps drawing into it
  kad.append(j, kata, fig);
  document.body.replaceChildren(kad);
  const s = document.createElement('style'); s.textContent = gaya; document.head.append(s);
  return '';
}"""


def ada_angka(teks: str) -> bool:
    """A digit outside the product name "Terminal 3" (a name, not a count)."""
    return any(c.isdigit() for c in teks.replace("Terminal 3", ""))


def main() -> int:
    if not HALAMAN.is_file():
        print(f"missing {HALAMAN}; run bash demo/run.sh first", file=sys.stderr)
        return 2
    kamus = json.loads((AKAR / "papan" / "bahasa" / "en.json").read_text())
    tajuk, sub = kamus["kad.tajuk"], kamus["kad.sub"]
    if ada_angka(tajuk + sub):
        print("card text must not carry a number", file=sys.stderr)
        return 1
    with sync_playwright() as p:
        pelayar = p.chromium.launch()
        ctx = pelayar.new_context(viewport={"width": LEBAR, "height": TINGGI}, color_scheme="light")
        pg = ctx.new_page()
        pg.goto(HALAMAN.as_uri())
        pg.wait_for_load_state("networkidle")
        salah = pg.evaluate(SUSUN, [tajuk, sub, GAYA])
        if salah:
            print(salah, file=sys.stderr)
            return 1
        pg.wait_for_timeout(5200)  # let agents leave their desks so the scene shows a request in flight
        teks = pg.evaluate("() => document.body.innerText")
        if ada_angka(teks):
            print(f"card shows a digit: {teks!r}", file=sys.stderr)
            return 1
        KELUAR.parent.mkdir(parents=True, exist_ok=True)
        pg.screenshot(path=str(KELUAR))
        pelayar.close()
    isi = KELUAR.read_bytes()
    lebar, tinggi = struct.unpack(">II", isi[16:24])
    if (lebar, tinggi) != (LEBAR, TINGGI) or len(isi) > HAD:
        print(f"{KELUAR.name}: {lebar}x{tinggi}, {len(isi)} bytes (want {LEBAR}x{TINGGI}, <= {HAD})", file=sys.stderr)
        return 1
    print(f"ok {KELUAR} {lebar}x{tinggi} {len(isi)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
