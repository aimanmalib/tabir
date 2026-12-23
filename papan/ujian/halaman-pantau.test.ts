// The watch on the published pages (ADR-0027): the offer's data on the check page, the page a link opens, the counts on
// the dashboard, and the parts of the browser script that work without a document.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import lalai from "../../cli/lalai.json" with { type: "json" };
import { idKunci } from "../../cli/src/pantau-stor.ts";
import { kodTelegram } from "../../cli/src/pantau-telegram.ts";
import type { KonfigPantauHalaman } from "../src/halaman-pantau.ts";
import type { KonfigSemakHalaman } from "../src/halaman-semak.ts";
import { janaHalaman, muatKamusPapan } from "../src/jana.ts";
import type { Sumber } from "../src/model.ts";
import type { DataPantau } from "../src/pantau.ts";
import { cipta, jalankan, stor, type Nod } from "./dom-olok.ts";

const baca = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const CONTOH = JSON.parse(readFileSync(new URL("../../contoh/papan-sumber.json", import.meta.url), "utf8")) as Sumber;
const SEMAK = { ...lalai.semak, aktif: true } as KonfigSemakHalaman;
const PANTAU: KonfigPantauHalaman = { aktif: true, papar: true, selang_minit: 45, tamat_hari: 12 };
const LAMAN = ["check/watch/index.html", "ms/check/watch/index.html"];

const muka = (o: { semak?: KonfigSemakHalaman; pantau?: KonfigPantauHalaman; data?: DataPantau } = {}) =>
  Object.fromEntries(janaHalaman({ ...CONTOH, ...(o.data ? { pantau: o.data } : {}) }, {
    papan: { hari: 14, pautan_repo: "https://github.com/example/tabir" }, semak: o.semak ?? SEMAK, pantau: o.pantau,
  }).map((h) => [h.fail, h.html]));
type Blok = { api: string; ke?: string; hari?: number; teks: Record<string, string>; semak?: Record<string, string> };
const blok = (html: string, id = "pantau-data"): Blok | null => {
  const m = new RegExp(`<script type="application/json" id="${id}">([^<]*)</script>`).exec(html);
  return m ? (JSON.parse(m[1]!) as Blok) : null;
};

describe("while the watch is not shown", () => {
  it("no page mentions it, and its own page says it is not open", () => {
    for (const m of [muka(), muka({ pantau: { ...PANTAU, papar: false } }), muka({ pantau: PANTAU, semak: { ...SEMAK, aktif: false } })]) {
      for (const [f, html] of Object.entries(m)) {
        expect(blok(html), f).toBeNull();
        expect(html, f).not.toContain('id="pantauan"');
        expect(html, f).not.toContain("TabirPantau");
      }
      expect(m[LAMAN[0]!]).toContain("Watching domains is not open yet.");
      expect(m[LAMAN[1]!]).toContain("Pantauan domain belum dibuka.");
    }
    expect(blok(muka()["check/index.html"]!, "semak-data")!.teks.simpan).toMatch(/^Tabir does not store the domain\./);
  });
});

describe("while it is shown", () => {
  const m = muka({ pantau: PANTAU });

  it("offers a watch from the check page and says when a domain is stored, with the limits from the config", () => {
    for (const [f, api] of [["check/index.html", "../check/watch/api"], ["ms/check/index.html", "../../check/watch/api"]] as const) {
      const d = blok(m[f]!)!;
      expect([d.api, d.ke]).toEqual([api, "watch/"]);
      expect(d.teks.tawar_ayat).toContain("45");
      expect(blok(m[f]!, "semak-data")!.teks.simpan).toContain("12");
      expect(m[f]!.indexOf("g.TabirSemak =")).toBeLessThan(m[f]!.indexOf("g.TabirPantau ="));
    }
    expect(blok(m["check/index.html"]!, "semak-data")!.teks.simpan).toMatch(/^Tabir does not store the domain unless you press Watch, and a watch ends by itself after 12 days\./);
    expect(blok(m["ms/check/index.html"]!, "semak-data")!.teks.simpan).toMatch(/kecuali anda menekan Pantau, dan pantauan tamat sendiri selepas 12 hari\./);
    // The dashboard's form only hands the name over, so it carries no offer.
    expect(blok(m["index.html"]!)).toBeNull();
  });

  it("has a page per language, out of search results, with no unfilled text and Stop behind a second press", () => {
    for (const [f, api] of [[LAMAN[0]!, "../../check/watch/api"], [LAMAN[1]!, "../../../check/watch/api"]] as const) {
      const html = m[f]!;
      expect(html).toContain('<meta name="robots" content="noindex">');
      const d = blok(html)!;
      expect([d.api, d.hari]).toEqual([api, 12]);
      for (const [k, v] of Object.entries({ ...d.teks, ...d.semak })) expect(v, k).not.toMatch(/^(pantau|semak)\./);
      expect(html).toMatch(/id="pantau-sahkan"[^>]*hidden/);
      expect(html).toContain('id="pantau-hasil"');
    }
    expect(m["index.html"]).not.toContain("noindex");
    expect(m["check/index.html"]).not.toContain("noindex");
    expect(m[LAMAN[0]!]).toContain('href="../../ms/check/watch/"');
    expect(m[LAMAN[1]!]).toContain('href="../../../check/watch/"');
  });

  it("offers Telegram only when a bot is named, in both languages", () => {
    const ada = muka({ pantau: { ...PANTAU, telegram: { bot: "example_watch_bot" } } });
    for (const f of LAMAN) {
      expect(m[f]).not.toContain("pantau-telegram\"");
      expect(blok(m[f]!)!.teks.telegram_ayat).toBeUndefined();
      expect(ada[f]).toMatch(/id="pantau-telegram"[^>]*hidden/);
      const d = blok(ada[f]!)! as Blok & { bot: string };
      expect(d.bot).toBe("example_watch_bot");
      for (const n of ["telegram_ayat", "telegram_ada", "telegram_tamat"]) expect(d.teks[n], n).not.toMatch(/^(undefined|pantau\.)/);
    }
    expect(ada["check/index.html"]).not.toContain("example_watch_bot");
  });

  it("stops offering with the switch off, while links already given out still open", () => {
    const mati = muka({ pantau: { ...PANTAU, aktif: false } });
    expect(blok(mati["check/index.html"]!)).toBeNull();
    expect(blok(mati[LAMAN[0]!]!)).not.toBeNull();
    expect(blok(mati["check/index.html"]!, "semak-data")!.teks.simpan).toMatch(/^Tabir does not store the domain\./);
  });

  it("counts other people's watches on the dashboard, and our own tests in a sentence apart", () => {
    const data = { permintaan: 3, aktif: 2, did_sendiri: 3, panggilan: 41, kredit: 4141, ujian: 1 };
    const bahagian = (html: string) => /<section id="pantauan"[\s\S]*?<\/section>/.exec(html)![0];
    const en = bahagian(muka({ pantau: PANTAU, data })["index.html"]!);
    expect([...en.matchAll(/class="angka">([^<]*)</g)].map((x) => x[1])).toEqual(["2", "41", "4,141"]);
    expect(en).toContain("Of 3 requests so far.");
    expect(en).toContain("We ran 1 test of our own, counted apart.");
    // Only our test so far: when it opened and how to ask, not a row of zeros.
    const kosong = bahagian(muka({ pantau: { ...PANTAU, dibuka: "2026-11-15" }, data: { permintaan: 0, aktif: 0, did_sendiri: 0, panggilan: 0, kredit: 0, ujian: 1 } })["ms/index.html"]!);
    expect(kosong).not.toContain('class="angka"');
    expect(kosong).toContain("<p>Dibuka sejak 15 Nov. Semak satu domain, kemudian tekan Pantau domain ini. Kami menjalankan 1 ujian sendiri");
  });

  it("uses the same text keys in both languages", () => {
    const k = (b: "en" | "ms") => Object.keys(muatKamusPapan(b)).filter((x) => x.startsWith("pantau."));
    expect(k("ms")).toEqual(k("en"));
  });
});

describe("browser script", () => {
  interface Klien {
    lipatan: (tamat: string, hari: number, ubah: { masa: string }[], kini: number) => { lepas: boolean; ubah: boolean }[];
    tawar: (doc: object, cfg: object, hasil: object) => { ringkas: Nod; penuh: Nod };
    pautanTelegram: (cfg: object, kunci: string) => Promise<string>;
    tanya: (cfg: object, badan: object, ambil: unknown) => Promise<{ ok: boolean; tiada: boolean; mesej: string }>;
  }
  const ctx: { TabirPantau?: Klien; TabirSemak?: { keJawapan: (kotak: object) => void }; fetch?: unknown; localStorage?: object; location?: object } = {};
  jalankan(["semak.js", "pantau.js"], ctx);
  const k = ctx.TabirPantau!;

  it("makes the bot's link from the key with the code the engine expects, and without the key or its id", async () => {
    Object.assign(ctx, { crypto: globalThis.crypto, TextEncoder });
    const kunci = "a".repeat(32);
    const u = await k.pautanTelegram({ bot: "example_watch_bot", bahasa: "ms" }, kunci);
    expect(u).toBe(`https://t.me/example_watch_bot?start=${kodTelegram(idKunci(kunci))}_ms`);
    expect(u).not.toContain(kunci);
    expect(u).not.toContain(idKunci(kunci).slice(0, 32));
  });

  it("draws one fold a day up to today, and marks the days something changed", () => {
    const l = k.lipatan("2026-12-31T06:00:00Z", 30, [{ masa: "2026-12-02T05:00:00Z" }, { masa: "2026-12-03T07:00:00Z" }, { masa: "2020-01-01T00:00:00Z" }], Date.parse("2026-12-04T06:00:00Z"));
    expect(l).toHaveLength(30);
    expect(l.filter((x) => x.lepas)).toHaveLength(4);
    expect(l.flatMap((x, i) => (x.ubah ? [i] : []))).toEqual([0, 2]);
  });

  it("offers the watch twice with one request between them, and says a refusal beside the button that was pressed", async () => {
    const cfg = { api: "api", bahasa: "en", ke: "watch/", teks: { rangkaian: "no answer", butang: "Watch", butang_sibuk: "Asking", ringkas: "short", ringkas_ada: "already", tawar_buka: "Open" } };
    const badan: string[] = [];
    let jawab: (r: object) => void = () => undefined;
    const simpan: Record<string, string> = {};
    const pergi: string[] = [];
    ctx.localStorage = stor(simpan);
    ctx.location = { assign: (u: string) => pergi.push(u) };
    ctx.fetch = (_: string, i: { body: string }) => { badan.push(i.body); return new Promise((r) => { jawab = r; }); };
    const balas = async (ok: boolean, isi: object) => { jawab({ ok, json: () => Promise.resolve(isi) }); await new Promise((r) => setTimeout(r, 0)); };

    const { ringkas, penuh } = k.tawar(cipta, cfg, { domain: "shop.example.com" });
    const [atas, bawah] = [ringkas.cari("button")[0]!, penuh.cari("button")[0]!];
    const status = (n: Nod) => n.cari("p").find((p) => p.atribut.role === "status")!;
    for (const [ditekan, sebelah, lain] of [[atas, ringkas, penuh], [bawah, penuh, ringkas]] as const) {
      badan.length = 0;
      ditekan.tekan();
      expect([atas, bawah].map((b) => [b.disabled, b.textContent])).toEqual([[true, "Asking"], [true, "Asking"]]);
      expect(badan).toEqual([JSON.stringify({ tindakan: "minta", domain: "shop.example.com", bahasa: "en" })]);
      status(lain).textContent = "";
      await balas(false, { kod: "penuh", mesej: "full" });
      expect([atas, bawah].map((b) => [b.disabled, b.textContent])).toEqual([[false, "Watch"], [false, "Watch"]]);
      expect([status(sebelah).textContent, status(lain).textContent]).toEqual(["full", ""]);
    }
    atas.tekan();
    await balas(true, { kunci: "b".repeat(32) });
    expect(pergi).toEqual([`watch/#${"b".repeat(32)}`]);
    // Now this browser has its one watch: both places lead back to it and neither asks for another.
    const ada = k.tawar(cipta, cfg, { domain: "other.example.com" });
    for (const n of [ada.ringkas, ada.penuh]) {
      expect(n.cari("button")).toEqual([]);
      expect(n.cari("a").map((a) => a.atribut.href)).toEqual(["watch/"]);
    }
  });

  it("brings the top of an answer to the top of the screen, after focus that does not scroll", () => {
    const urutan: unknown[] = [];
    ctx.TabirSemak!.keJawapan({ focus: (o: unknown) => urutan.push(["focus", o]), scrollIntoView: (o: unknown) => urutan.push(["scroll", o]) });
    expect(JSON.parse(JSON.stringify(urutan))).toEqual([["focus", { preventScroll: true }], ["scroll", { block: "start" }]]);
  });

  it("puts the key in the body only, and takes a watch for ended only when the service says so", async () => {
    const cfg = { api: "api", bahasa: "ms", teks: { rangkaian: "tiada jawapan" } };
    const dihantar: { url: string; body: string }[] = [];
    const ambil = (status: number, isi: unknown) => (url: string, init: { body: string }) => {
      dihantar.push({ url, body: init.body });
      return Promise.resolve({ ok: status === 200, status, json: () => (isi === undefined ? Promise.reject(new Error("html")) : Promise.resolve(isi)) });
    };
    const badan = () => ({ tindakan: "baca", kunci: "a".repeat(32) });
    expect(await k.tanya(cfg, badan(), ambil(200, { domain: "x" }))).toMatchObject({ ok: true });
    expect(dihantar[0]).toEqual({ url: "api", body: JSON.stringify({ ...badan(), bahasa: "ms" }) });
    expect(await k.tanya(cfg, badan(), ambil(404, { kod: "pantau_tiada", mesej: "tamat" }))).toMatchObject({ ok: false, tiada: true, mesej: "tamat" });
    expect(await k.tanya(cfg, badan(), ambil(404, undefined))).toMatchObject({ ok: false, tiada: false, mesej: "tiada jawapan" });
    expect(await k.tanya(cfg, badan(), () => Promise.reject(new TypeError("offline")))).toMatchObject({ ok: false, tiada: false });
  });

  it("never puts a page key in a request address or the domain in storage that outlives the tab", () => {
    const s = baca("pantau.js");
    expect(s).not.toMatch(/URLSearchParams|location\.search|innerHTML|\?kunci=/);
    expect(s.match(/setItem\([^)]*\)/g)).toEqual(["setItem(SIMPAN, k)", "setItem(BAWA, JSON.stringify({ domain: domain, masa: jawapan.masa, semakan: jawapan.semakan })"]);
    expect(s).toContain("localStorage.setItem(SIMPAN, k)");
    expect(s).toContain("sessionStorage.setItem(BAWA,");
  });
});
