#!/usr/bin/env python3
"""Record one real domain check as a short upright clip (needs Python Playwright with Chromium, and ffmpeg).

Opens the published check page, types the domain, presses the button and moves down through the answer. The typing and
the wait are screenshots with the time each was taken, so the wait in the clip is the wait that happened; the answer is
one tall screenshot that ffmpeg pans over, so the movement is smooth on a slow machine.
  --tanda FILE    header value from `node semak/tanda.js <domain>`: the check is counted as our own test, not a visitor
  --simpan FILE   keep the service's answer and how long it took
  --main FILE     play a kept answer back at the same speed (a second format or language without a second call)
Writes the images, states.txt (ffmpeg concat list) and render.sh into <out folder>; `sh render.sh` there makes clip.mp4.
Usage:
  scripts/rakam-semak.py <check page url> <domain> <out folder> --saiz 1080x1920 (--tanda FILE [--simpan FILE] | --main FILE)
Not part of the CI gate.
"""
import argparse
import json
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

# Clip size -> CSS pixels to clip pixels, then the space above and below the page in clip pixels.
RUPA = {"1080x1920": (2.5, 190, 230), "1080x1350": (2.0, 130, 0), "1170x2532": (3.0, 0, 0)}  # the last one is a whole phone screen, for a frame in the demo film
FPS = 30
TANDA = Path(__file__).resolve().parent.parent / "brand" / "logo.svg"
TAIP, MULA, SEBELUM, SENTUH = 0.085, 0.9, 0.35, 0.35  # seconds: per letter, before typing, before the press, the press
TURUN, BACA, TATAL, AKHIR = 0.6, 1.4, 3.2, 1.4        # seconds: down to the answer, hold, pan, hold
JARI = """([x, y]) => {
  const j = document.createElement('div');
  j.id = 'jari';
  j.style.cssText = `position:absolute;z-index:99;left:${x - 22}px;top:${y - 22}px;width:40px;height:40px;border-radius:50%;`
    + 'pointer-events:none;background:rgba(24,24,40,.28);border:2px solid rgba(255,255,255,.9)';
  document.body.appendChild(j);
}"""


def bar(pelayar, url: str, saiz: tuple[int, int], atas: int, keluar: Path) -> None:
    """The backdrop: brand mark and the page address above the space the recording fills."""
    u = urlsplit(url)
    pg = pelayar.new_page(viewport={"width": saiz[0], "height": saiz[1]})
    pg.set_content(f"""<body style="margin:0;background:#1b1a3a;color:#fff;font:600 40px 'DejaVu Sans Mono',monospace">
      <div style="height:{atas}px;display:flex;align-items:center;justify-content:center;gap:28px">
      <span style="display:block;width:68px;height:68px">{TANDA.read_text()}</span><span>{u.netloc}{u.path.rstrip('/')}</span></div></body>""")
    pg.evaluate("() => { const s = document.querySelector('svg'); s.setAttribute('width', 68); s.setAttribute('height', 68); }")
    pg.screenshot(path=str(keluar / "bar.png"))
    pg.close()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("domain")
    ap.add_argument("keluar", type=Path)
    ap.add_argument("--saiz", choices=sorted(RUPA), required=True)
    mod = ap.add_mutually_exclusive_group(required=True)
    mod.add_argument("--tanda", type=Path)
    mod.add_argument("--main", type=Path)
    ap.add_argument("--simpan", type=Path)
    a = ap.parse_args()
    lebar, tinggi = (int(x) for x in a.saiz.split("x"))
    skala, atas, bawah = RUPA[a.saiz]
    ruang = tinggi - atas - bawah
    muka = {"width": round(lebar / skala), "height": round(ruang / skala)}
    a.keluar.mkdir(parents=True, exist_ok=True)
    keadaan: list[tuple[str, float]] = []  # (image, seconds shown)
    ukur: dict = {}

    def hala(route):
        t0 = time.monotonic()
        if a.main:
            ukur.update(json.loads(a.main.read_text()))
            pg.wait_for_timeout(ukur["ms"])
            route.fulfill(status=200, content_type="application/json", body=json.dumps(ukur["jawapan"]))
            return
        r = route.fetch(headers={**route.request.headers, "x-tabir-ujian": a.tanda.read_text().strip()}, timeout=60_000)
        ukur.update(status=r.status, ms=round((time.monotonic() - t0) * 1000), jawapan=r.json())
        if a.simpan:
            a.simpan.write_text(json.dumps(ukur))
        route.fulfill(response=r)

    def petik(saat: float) -> None:
        nama = f"s{len(keadaan):03d}.png"
        pg.screenshot(path=str(a.keluar / nama))
        keadaan.append((nama, saat))

    with sync_playwright() as p:
        pelayar = p.chromium.launch()
        bar(pelayar, a.url, (lebar, tinggi), atas, a.keluar)
        ctx = pelayar.new_context(viewport=muka, device_scale_factor=skala, color_scheme="light", is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.route("**/check/api", hala)
        pg.goto(a.url, wait_until="networkidle")
        medan, butang = pg.locator("#semak-domain"), pg.locator("#semak-borang button")
        # The question at the top of the frame; further down only if the form would not fit.
        y0 = pg.evaluate("""(t) => {
          const y = (e) => e.getBoundingClientRect(), h = y(document.querySelector('h1')).top + scrollY - 20;
          const b = y(document.getElementById('semak-status')).bottom + scrollY + 40 - t;
          scrollTo(0, Math.round(Math.max(0, h, b)));
          return scrollY;
        }""", muka["height"])
        petik(MULA)
        for huruf in a.domain:
            medan.press_sequentially(huruf)
            petik(TAIP)
        keadaan[-1] = (keadaan[-1][0], SEBELUM)
        k = butang.bounding_box()
        pg.evaluate(JARI, [k["x"] + k["width"] / 2, k["y"] + k["height"] / 2 + y0])
        petik(SENTUH)
        pg.evaluate("document.getElementById('jari').remove()")
        butang.click(no_wait_after=True)
        hasil = pg.locator("#semak-hasil .hasil-kepala")
        t = t0 = time.monotonic()
        while hasil.count() == 0:
            if t - t0 > 60:
                print("FAIL no answer after 60 s:", pg.locator("#semak-status").inner_text(), file=sys.stderr)
                return 1
            petik(0)
            kini = time.monotonic()
            keadaan[-1] = (keadaan[-1][0], kini - t)
            t = kini
        y1, y2 = pg.locator("#semak-hasil").evaluate("e => { const r = e.getBoundingClientRect(); return [r.top + scrollY - 16, r.bottom + scrollY + 16]; }")
        y2 = max(y1, y2 - muka["height"])
        pg.evaluate("document.activeElement && document.activeElement.blur()")
        pg.screenshot(path=str(a.keluar / "answer.png"), full_page=True)
        pelayar.close()
    if ukur.get("status") != 200:
        print(f"FAIL service answered {ukur.get('status')}", file=sys.stderr)
        return 1
    (a.keluar / "states.txt").write_text("".join(f"file '{n}'\nduration {d:.4f}\n" for n, d in keadaan) + f"file '{keadaan[-1][0]}'\n")
    depan, belakang = sum(d for _, d in keadaan), TURUN + BACA + TATAL + AKHIR
    lembut = lambda dari, saat: f"(clip((t-{dari})/{saat},0,1)*clip((t-{dari})/{saat},0,1)*(3-2*clip((t-{dari})/{saat},0,1)))"  # noqa: E731
    y = f"{y0 * skala:.0f}+{(y1 - y0) * skala:.0f}*{lembut(0, TURUN)}+{(y2 - y1) * skala:.0f}*{lembut(TURUN + BACA, TATAL)}"
    (a.keluar / "render.sh").write_text(f"""set -e
ffmpeg -v error -y -f concat -i states.txt -loop 1 -framerate {FPS} -t {belakang} -i answer.png -loop 1 -framerate {FPS} -i bar.png \\
  -f lavfi -i anullsrc=r=48000:cl=stereo -filter_complex "
  [0:v]fps={FPS},trim=duration={depan:.3f},setpts=PTS-STARTPTS,scale={lebar}:{ruang},setsar=1,format=rgb24[a];
  [1:v]crop={lebar}:{ruang}:0:'{y}':exact=1,setsar=1,format=rgb24[b];
  [a][b]concat=n=2:v=1[p];
  [2:v][p]overlay=0:{atas}:shortest=1:format=rgb,format=yuv420p[v]" -map "[v]" -map 3:a -t {depan + belakang:.3f} \\
  -c:v libx264 -crf 18 -preset medium -colorspace bt709 -c:a aac -b:a 96k -movflags +faststart "${{1:-clip.mp4}}"
""")
    print(f"ok check {ukur['ms']} ms, clip {depan + belakang:.1f} s, {len(keadaan)} states")
    return 0


if __name__ == "__main__":
    sys.exit(main())
