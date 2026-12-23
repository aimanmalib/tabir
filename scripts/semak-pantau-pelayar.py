#!/usr/bin/env python3
"""Browser walk of the domain watch, with no Terminal 3 call (needs Python Playwright with Chromium and WebKit).

Serves the pages and the service locally (scripts/pantau-olok.ts), then in each browser and language: check a made-up
domain, wait out one refusal (Cancel it once, then let it send itself), see the answer and Watch without scrolling, press it, read that answer on the waiting page, an answer with changes, a failed read, stop, and open the dead link again.
At every step: no horizontal scroll, no control wider or shorter than it should be, no console error, no key or domain
in any request address.
Usage: scripts/semak-pantau-pelayar.py [screenshot folder]. Exit 0 = all good. Not part of the CI gate.
"""
import hashlib, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

AKAR = Path(__file__).resolve().parent.parent
MUKA = [("webkit", 390, "en", "light"), ("webkit", 320, "ms", "dark"), ("chromium", 1440, "en", "dark"), ("chromium", 1440, "ms", "light")]
SERENTAK = len(MUKA)  # each walk is mostly waiting, so they run side by side
DOMAIN = "shop.example.com"

UKUR = """() => {
  const salah = [], h = document.documentElement;
  if (h.scrollWidth > h.clientWidth) salah.push('horizontal scroll ' + h.scrollWidth + '>' + h.clientWidth);
  const nampak = [...document.querySelectorAll('main .butang, main button')].filter(b => b.offsetParent);
  for (const b of nampak) {
    const r = b.getBoundingClientRect();
    if (r.height < 44) salah.push('control under 44px: ' + b.textContent);
    if (r.right > h.clientWidth) salah.push('control past the edge: ' + b.textContent);
  }
  for (let i = 0; i < nampak.length; i++) for (let j = i + 1; j < nampak.length; j++) {
    const a = nampak[i].getBoundingClientRect(), b = nampak[j].getBoundingClientRect();
    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) salah.push('controls overlap');
  }
  return salah;
}"""

# Where the answer and the first Watch button sit on the screen right after a check, in CSS pixels from the top.
LETAK = """() => ({ atas: Math.round(document.getElementById('semak-hasil').getBoundingClientRect().top),
  butang: Math.round(document.querySelector('.tawar-ringkas .butang').getBoundingClientRect().bottom), tatal: Math.round(scrollY) })"""


def jalan(enjin: str, lebar: int, bahasa: str, tema: str, url: str, gambar: Path | None) -> list[str]:
    nama = f"{enjin} {lebar} {bahasa} {tema}"
    salah: list[str] = []
    akar = url + ("ms/" if bahasa == "ms" else "")
    with sync_playwright() as p:
        pelayar = getattr(p, enjin).launch()
        opsyen = dict(p.devices["iPhone 13"]) if enjin == "webkit" else {"viewport": {"width": lebar, "height": 900}}
        if enjin == "webkit" and lebar != 390:
            opsyen["viewport"] = {"width": lebar, "height": 660}
        ctx = pelayar.new_context(**opsyen, color_scheme=tema)
        ctx.set_default_timeout(60_000)
        pg = ctx.new_page()
        alamat: list[str] = []
        pg.on("request", lambda r: alamat.append(r.url))
        # The refusals this walk asks for show as failed resources; everything else counts.
        pg.on("console", lambda m: salah.append(f"{nama}: console {m.text}") if m.type == "error" and not re.search("404|503", m.text) else None)
        pg.on("pageerror", lambda e: salah.append(f"{nama}: page error {e}"))

        def langkah(apa: str, penuh: bool = True) -> None:
            salah.extend(f"{nama} {apa}: {x}" for x in pg.evaluate(UKUR))
            if gambar:
                pg.screenshot(path=str(gambar / f"pantau-{enjin}-{lebar}-{bahasa}-{tema}-{apa}.png"), full_page=penuh)

        pg.goto(akar + "check/")
        pg.fill("#semak-domain", DOMAIN)
        # Two refusals: a long wait, so that a slow screenshot cannot outlast it before Cancel, then a short one.
        saat = iter((90, 10))
        pg.route("**/check/api", lambda r: r.fulfill(status=503, json={"kod": "sibuk", "mesej": "busy", "cuba_semula": next(saat)}), times=2)
        pg.click("#semak-borang button")
        expect(pg.locator("#semak-batal")).to_be_visible()
        langkah("giliran", penuh=False)
        pg.click("#semak-batal")
        expect(pg.locator("#semak-batal")).to_be_hidden()
        expect(pg.locator("#semak-domain")).to_be_focused()
        pg.click("#semak-borang button")  # refused once more, then it sends itself
        expect(pg.locator("#semak-batal")).to_be_visible()
        tawar = pg.locator(".tawar-pantau button")
        expect(tawar).to_be_visible()
        letak = pg.evaluate(LETAK)
        if not (0 <= letak["atas"] <= 80 and 0 <= letak["butang"] <= 600):
            salah.append(f"{nama}: after a check the answer or the Watch button is off the screen: {letak}")
        kongsi = pg.locator("#semak-hasil .kongsi .butang")
        expect(kongsi).to_be_visible()
        if (pg.evaluate("typeof navigator.share") == "function") != (kongsi.evaluate("e => e.tagName") == "BUTTON"):
            salah.append(f"{nama}: Share is not the system's sheet where there is one")
        langkah("jawapan", penuh=False)
        langkah("tawar")
        pg.click(".tawar-ringkas button")
        pg.wait_for_url(re.compile(r"/check/watch/#[0-9a-f]{32}$"))
        kunci = pg.url.split("#")[1]
        expect(pg.locator(".hasil-nama")).to_have_text(DOMAIN)
        expect(pg.locator(".pantau-asal")).to_be_visible()
        expect(pg.locator(".hasil-baris")).to_have_count(6)
        expect(pg.locator("#pantau-kongsi .butang")).to_be_visible()
        kod = hashlib.sha256(("telegram:" + hashlib.sha256(kunci.encode()).hexdigest()).encode()).hexdigest()[:32]
        expect(pg.locator("#pantau-telegram-buka")).to_be_visible()
        expect(pg.locator("#pantau-telegram-buka")).to_have_attribute("href", f"https://t.me/example_watch_bot?start={kod}_{bahasa}")
        langkah("tunggu")
        for jenis, telegram in (("tenang", None), ("gagal", "ada"), ("ubah", "tamat")):
            ctx.request.post(url + "__hasil", data=json.dumps({"kunci": kunci, "jenis": jenis, **({"telegram": telegram} if telegram else {})}))
            pg.reload()
            expect(pg.locator(".berubah")).to_be_visible()
            if telegram:
                expect(pg.locator("#pantau-telegram-buka")).to_be_hidden()
            expect(pg.locator("#pantau-telegram-ayat")).not_to_be_empty()
            langkah(jenis)
            if pg.locator(".pantau-asal").count() or pg.evaluate("sessionStorage.length"):
                salah.append(f"{nama} {jenis}: the check's answer is still kept beside the agent's own")
        # This browser has its one watch: the check page points back to it.
        pg.goto(akar + "check/")
        pg.fill("#semak-domain", DOMAIN)
        pg.click("#semak-borang button")
        expect(pg.locator(".tawar-pantau a")).to_be_visible()
        langkah("sudah-ada")
        pg.click(".tawar-pantau a")
        expect(pg.locator(".berubah")).to_be_visible()
        if not pg.url.endswith("#" + kunci):
            salah.append(f"{nama}: the way back lost the key")
        pg.click("#pantau-henti")
        expect(pg.locator("#pantau-ya")).to_be_focused()
        langkah("sahkan", penuh=False)
        pg.click("#pantau-tidak")
        expect(pg.locator("#pantau-ya")).to_be_hidden()
        pg.click("#pantau-henti")
        pg.click("#pantau-ya")
        expect(pg.locator("#pantau-mula")).to_be_visible()
        if "#" in pg.url or pg.locator(".hasil-nama").count():
            salah.append(f"{nama}: something of the watch is left after Stop")
        expect(pg.locator("#pantau-kongsi")).to_be_hidden()
        expect(pg.locator("#pantau-telegram")).to_be_hidden()
        langkah("dihenti")
        pg.goto(akar + "check/watch/#" + kunci)
        expect(pg.locator("#pantau-mula")).to_be_visible()
        langkah("tamat")
        if pg.evaluate("localStorage.getItem('tabir-pantau')"):
            salah.append(f"{nama}: the key is kept after Stop")
        if any(DOMAIN in a or kunci in a.split("#")[0] for a in alamat):
            salah.append(f"{nama}: a key or a domain in a request address")
        pg.goto(akar)
        pg.locator("#pantauan").scroll_into_view_if_needed()
        langkah("papan", penuh=False)
        pelayar.close()
    return salah


def main() -> int:
    expect.set_options(timeout=60_000)  # its own default is 5 s, whatever the context's; a busy host needs more
    gambar = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if gambar:
        gambar.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="tabir-pantau-") as t:
        servis = subprocess.Popen([os.environ.get("NODE", "node"), str(AKAR / "scripts" / "pantau-olok.ts"), t], stdout=subprocess.PIPE, text=True)
        try:
            port = (servis.stdout.readline() if servis.stdout else "").strip()
            if not port:
                return 1
            with ThreadPoolExecutor(SERENTAK) as kolam:
                kerja = [kolam.submit(jalan, *m, f"http://127.0.0.1:{port}/", gambar) for m in MUKA]
                salah = [x for k in kerja for x in k.result()]
        finally:
            servis.terminate()
            servis.wait(10)
    print("\n".join([*salah, f"{len(MUKA)} walks, {len(salah)} problems"]))
    return 1 if salah else 0


if __name__ == "__main__":
    sys.exit(main())
