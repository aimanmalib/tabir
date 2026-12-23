#!/usr/bin/env python3
"""Draw the large share cards in brand/ (needs Python Playwright + Chromium). Not part of the CI gate.

The dashboard's card, `scripts/tangkap-kad.py [page] [out.png]`: run `bash demo/run.sh` first; it writes
demo/keluaran/index.html. The script opens that page at 1200 x 630, keeps the live pixel world (the canvas and its
script keep running), the brand mark and the card lines `kad.tajuk` / `kad.sub`, and drops everything else.
The check page's cards, `scripts/tangkap-kad.py --semak [out folder]`: one for each language, from the page itself as
scripts/pantau-olok.ts serves it (no Terminal 3 call): the page's question and the line `kad.semak_sub`, the curtain,
and the answer panel drawn by the page's own script for a made-up name.
Text comes from papan/bahasa. No card carries a number: social sites cache it for weeks, so a count on it would go
stale. The script fails if a result is not 1200 x 630, is over 300 KB, or shows a digit (the name "Terminal 3" aside).
"""
import json
import os
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

AKAR = Path(__file__).resolve().parent.parent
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


# The question, the curtain it goes through, the answer: the same order as the pixel world. The panel runs off the edge.
GAYA_SEMAK = """
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { margin: 0; background: var(--kertas); }
.kad { margin: 0; padding: 0; max-width: none; width: 1200px; height: 630px; display: grid; grid-template-columns: 500px 72px 1fr; }
.kad .kiri { padding: 56px 36px 56px 64px; display: flex; flex-direction: column; }
.kad .jenama { font-size: 2.1rem; gap: .9rem; margin: 0 0 auto; color: var(--dakwat); }
.kad .jenama svg { width: 3.4rem; height: 3.4rem; }
.kad h1 { font: 600 3.3rem/1.06 var(--serif); letter-spacing: -.015em; margin: 0 0 24px; color: var(--dakwat); }
html[lang="ms"] .kad h1 { font-size: 2.8rem; }  /* a longer question */
.kad .kiri p.ayat { font: 1.4rem/1.45 var(--sans); color: var(--kelabu); margin: 0 0 24px; }
.kad .tirai { border-top: 12px solid var(--dakwat); background: repeating-linear-gradient(90deg, var(--nila) 0 12px, var(--nila-2) 12px 24px, var(--nila-3) 24px 36px); }
.kad .semak-hasil { margin: 56px -24px -24px 48px; padding: 30px 60px 0 34px; max-width: none; border-radius: .75rem; overflow: hidden; }
.kad .hasil-nama { font-size: 2.15rem; }
.kad .hasil-baris { display: block; padding: 17px 0; font-size: 1.22rem; line-height: 1.4; }
.kad .hasil-baris dt { margin-bottom: 4px; }
.kad .hasil-masa, .kad .hasil-butir, .kad .hasil-nota { display: none; }
"""

SUSUN_SEMAK = """([tajuk, sub, gaya, semakan]) => {
  const jenama = document.querySelector('.kepala .jenama');
  const cfg = JSON.parse(document.getElementById('semak-data').textContent);
  cfg.langkah = false;  // the card shows answers, not what to add
  const buat = (nama, kelas, teks) => { const e = document.createElement(nama); e.className = kelas; if (teks) e.textContent = teks; return e; };
  const kad = buat('main', 'kad'), kiri = buat('div', 'kiri'), hasil = buat('div', 'semak-hasil');
  kiri.append(jenama.cloneNode(true), buat('h1', '', tajuk), buat('p', 'ayat', sub));
  TabirSemak.lukis(document, hasil, 'shop.example.com', { masa: '', semakan }, cfg);
  kad.append(kiri, buat('div', 'tirai'), hasil);
  document.body.replaceChildren(kad);
  const s = document.createElement('style'); s.textContent = gaya; document.head.append(s);
  return '';
}"""

# Answers whose sentences carry no number: one address, no mail, rules that only mark or report.
CONTOH = {
    "wujud": True, "alamat": {"ipv4": ["104.16.132.229"], "ipv6": []}, "mel": {"status": "menolak"}, "spf": {"status": "ada", "dasar": "softfail"},
    "dmarc": {"status": "ada", "dasar": "none", "naik": 0}, "caa": {"status": "tiada"}, "dnssec": "ada", "pertanyaan": 0, "gagal": [],
}


def lukis(pelayar, url: str, susun: str, nilai: list, tunggu_ms: int, keluar: Path) -> str:
    """Open a page, rearrange it into a card and save it. Returns what is wrong, or an empty string."""
    pg = pelayar.new_context(viewport={"width": LEBAR, "height": TINGGI}, color_scheme="light").new_page()
    pg.goto(url)
    pg.wait_for_load_state("networkidle")
    salah = pg.evaluate(susun, nilai)
    if salah:
        return salah
    pg.wait_for_timeout(tunggu_ms)
    teks = pg.evaluate("() => document.body.innerText")
    if ada_angka(teks):
        return f"card shows a digit: {teks!r}"
    keluar.parent.mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(keluar))
    isi = keluar.read_bytes()
    lebar, tinggi = struct.unpack(">II", isi[16:24])
    if (lebar, tinggi) != (LEBAR, TINGGI) or len(isi) > HAD:
        return f"{keluar.name}: {lebar}x{tinggi}, {len(isi)} bytes (want {LEBAR}x{TINGGI}, <= {HAD})"
    print(f"ok {keluar} {lebar}x{tinggi} {len(isi)} bytes")
    return ""


def kamus(bahasa: str) -> dict[str, str]:
    return json.loads((AKAR / "papan" / "bahasa" / f"{bahasa}.json").read_text())


def kad_papan(pelayar, hujah: list[str]) -> list[str]:
    halaman = Path(hujah[0]) if hujah else AKAR / "demo" / "keluaran" / "index.html"
    keluar = Path(hujah[1]) if len(hujah) > 1 else AKAR / "brand" / "og-1200x630.png"
    if not halaman.is_file():
        return [f"missing {halaman}; run bash demo/run.sh first"]
    k = kamus("en")
    # The wait lets agents leave their desks, so the scene shows a request in flight.
    return [lukis(pelayar, halaman.resolve().as_uri(), SUSUN, [k["kad.tajuk"], k["kad.sub"], GAYA], 5200, keluar)]


def kad_semak(pelayar, hujah: list[str]) -> list[str]:
    folder = Path(hujah[0]) if hujah else AKAR / "brand"
    with tempfile.TemporaryDirectory(prefix="tabir-kad-") as t:
        servis = subprocess.Popen([os.environ.get("NODE", "node"), str(AKAR / "scripts" / "pantau-olok.ts"), t], stdout=subprocess.PIPE, text=True)
        try:
            port = (servis.stdout.readline() if servis.stdout else "").strip()
            if not port:
                return ["the local pages did not start"]
            return [lukis(pelayar, f"http://127.0.0.1:{port}/{laluan}check/", SUSUN_SEMAK,
                          [kamus(b)["semak.tajuk"].replace("-", "\u2011"), kamus(b)["kad.semak_sub"], GAYA_SEMAK, CONTOH], 200, folder / f"og-check-{b}-1200x630.png")
                    for b, laluan in (("en", ""), ("ms", "ms/"))]
        finally:
            servis.terminate()
            servis.wait(10)


def main() -> int:
    hujah = sys.argv[1:]
    with sync_playwright() as p:
        pelayar = p.chromium.launch()
        salah = [x for x in (kad_semak(pelayar, hujah[1:]) if hujah[:1] == ["--semak"] else kad_papan(pelayar, hujah)) if x]
        pelayar.close()
    print("\n".join(salah), file=sys.stderr, end="\n" if salah else "")
    return 1 if salah else 0


if __name__ == "__main__":
    sys.exit(main())
