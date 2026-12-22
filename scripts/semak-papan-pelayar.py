#!/usr/bin/env python3
"""Browser layout check for the dashboard (needs Python Playwright with Chromium and WebKit).

Builds the sample pages once per run status, then in Chromium and WebKit (iPhone 13) at several widths checks:
  - no big value (.fakta .angka) breaks inside a word, and none is wider than its box;
  - the chart's axis labels end before the first bar starts;
  - the Terminal 3 count line fits its box and its mark sits beside the text, not on it
    (the "gagal" variant also carries a count that differs from the log);
  - the header brand mark is drawn, sits beside the name and clear of the language and theme controls;
  - the page has no horizontal scroll.
The tenant balance is raised to nine digits first, the length a real tenant shows.
Usage: scripts/semak-papan-pelayar.py [screenshot folder]. Exit 0 = all good. Not part of the CI gate.
"""
import json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import sync_playwright

AKAR = Path(__file__).resolve().parent.parent
LEBAR = [1440, 1024, 390, 320]
SERENTAK = 3  # browsers open at once
# Skipped runs never reach the page (the model shows the last attempted run), so they are not a variant.
STATUS = ["ok", "asas", "gagal"]

UKUR = """() => {
  const salah = [];
  for (const dd of document.querySelectorAll('.fakta .angka')) {
    const r = document.createRange();
    const teks = dd.textContent;
    for (const w of teks.split(/(\\s+)/)) {
      if (w.trim()) {
        const nod = [...dd.childNodes].concat([...dd.querySelectorAll('*')].flatMap(e => [...e.childNodes]))
          .find(n => n.nodeType === 3 && n.textContent.includes(w));
        if (nod) {
          const j = nod.textContent.indexOf(w);
          r.setStart(nod, j); r.setEnd(nod, j + w.length);
          const baris = new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top)));
          if (baris.size > 1) salah.push('word broken: ' + w);
        }
      }
    }
    if (dd.scrollWidth > dd.clientWidth + 1) salah.push('value wider than box: ' + teks.trim());
  }
  const svg = document.querySelector('svg.carta');
  if (svg) {
    const kanan = Math.max(...[...svg.querySelectorAll('text.nilai-paksi[text-anchor="end"]')].map(t => t.getBoundingClientRect().right));
    const bar = Math.min(...[...svg.querySelectorAll('rect')].map(b => b.getBoundingClientRect().left));
    if (kanan > bar) salah.push('axis label overlaps a bar');
  }
  const sm = document.querySelector('.semakan');
  if (!sm) salah.push('count line missing');
  else {
    if (sm.scrollWidth > sm.clientWidth + 1) salah.push('count line wider than box');
    const ikon = sm.querySelector('svg').getBoundingClientRect(), teks = sm.querySelector('span').getBoundingClientRect();
    if (ikon.right > teks.left) salah.push('count mark overlaps text');
  }
  const tanda = document.querySelector('.kepala .tanda'), nama = document.querySelector('.jenama span'), alat = document.querySelector('.kepala .alat');
  if (!tanda || !nama || !alat) salah.push('brand mark or header controls missing');
  else {
    const t = tanda.getBoundingClientRect(), n = nama.getBoundingClientRect(), a = alat.getBoundingClientRect();
    if (t.width < 24 || t.height < 24) salah.push('brand mark too small');
    if (t.right > n.left) salah.push('brand mark overlaps name');
    if (n.right > a.left && n.bottom > a.top && n.top < a.bottom) salah.push('brand name overlaps header controls');
  }
  const h = document.documentElement;
  if (h.scrollWidth > h.clientWidth) salah.push('horizontal scroll');
  return salah;
}"""


def bina(tmp: Path) -> list[tuple[str, Path]]:
    asal = json.loads((AKAR / "contoh" / "papan-sumber.json").read_text())
    hasil = []
    for st in STATUS:
        s = json.loads(json.dumps(asal))
        akhir = max(s["larian"], key=lambda l: l["masa"])
        akhir["status"] = st
        s["kredit"]["baki"] = 123_456_789  # a real tenant balance runs to nine digits
        if st == "gagal":
            s["semakan"]["t3"] += 12
        f = tmp / f"{st}.json"
        f.write_text(json.dumps(s))
        keluar = tmp / st
        subprocess.run([os.environ.get("NODE", "node"), str(AKAR / "papan" / "jana.js"), "--sumber", str(f), "--keluar", str(keluar)],
                       check=True, stdout=subprocess.DEVNULL, env={**os.environ, "TABIR_KONFIG": str(tmp / "tiada.json")})
        hasil += [(f"{st}-en", keluar / "index.html"), (f"{st}-ms", keluar / "ms" / "index.html")]
    return hasil


def periksa(enjin: str, lebar: int, halaman: list[tuple[str, Path]], gambar: Path | None) -> list[str]:
    """One browser at one width, every page and theme; its own Playwright, so widths can run side by side."""
    baris = []
    with sync_playwright() as p:
        pelayar = getattr(p, enjin).launch()
        opsyen = dict(p.devices["iPhone 13"]) if enjin == "webkit" and lebar == 390 else {"viewport": {"width": lebar, "height": 900}}
        ctx = pelayar.new_context(**opsyen)
        for tema in ("light", "dark"):
            for nama, f in halaman:
                pg = ctx.new_page()
                pg.emulate_media(color_scheme=tema)
                pg.goto(f.as_uri())
                salah = pg.evaluate(UKUR)
                if salah:
                    baris.append(f"FAIL {enjin} {lebar}px {tema} {nama}: {'; '.join(salah)}")
                if gambar and (nama in ("ok-en", "ok-ms") or (nama == "gagal-en" and lebar == 390)):
                    pg.screenshot(path=str(gambar / f"papan-{enjin}-{lebar}-{tema}-{nama}.png"), full_page=True)
                pg.close()
        pelayar.close()
    return baris


def main() -> int:
    gambar = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if gambar:
        gambar.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="tabir-papan-") as t, ThreadPoolExecutor(SERENTAK) as kolam:
        halaman = bina(Path(t))
        kerja = [kolam.submit(periksa, e, l, halaman, gambar) for e in ("chromium", "webkit") for l in LEBAR]
        gagal = [b for k in kerja for b in k.result()]
    print("\n".join([*gagal, f"{(n := 2 * len(LEBAR) * 2 * len(halaman)) - len(gagal)}/{n} layouts clean"]))
    return 1 if gagal else 0


if __name__ == "__main__":
    sys.exit(main())
