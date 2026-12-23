// Sharing the check: what the Share button sends and when it falls back to a WhatsApp link, and the two files for
// programs that read the site (llms.txt, sitemap.xml).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import lalai from "../../cli/lalai.json" with { type: "json" };
import type { KonfigPantauHalaman } from "../src/halaman-pantau.ts";
import type { KonfigSemakHalaman } from "../src/halaman-semak.ts";
import { janaKeluaran } from "../src/jana.ts";
import { PapanBocor } from "../src/kawal.ts";
import type { Sumber } from "../src/model.ts";
import { cipta, jalankan, Nod, stor } from "./dom-olok.ts";

const URL_AWAM = "https://papan.example.test/";
const DOMAIN = "shop.example.com";
const CONTOH = JSON.parse(readFileSync(new URL("../../contoh/papan-sumber.json", import.meta.url), "utf8")) as Sumber;
const PANTAU: KonfigPantauHalaman = { aktif: true, papar: true, selang_minit: 60, tamat_hari: 30 };
const fail = (o: { url?: string; semak?: object } = {}) => Object.fromEntries(janaKeluaran(CONTOH, {
  papan: { hari: 14, pautan_repo: "https://github.com/example/tabir", url_awam: o.url ?? URL_AWAM },
  semak: { ...lalai.semak, aktif: true, mcp_papar: true, ...o.semak } as KonfigSemakHalaman, pantau: PANTAU,
}).map((f) => [f.fail, String(f.isi)]));
type Kongsi = { butang: string; wa: string; wa_url: string; ayat: string; teks: string };
const blok = (html: string, id: string) =>
  JSON.parse(new RegExp(`<script type="application/json" id="${id}">([^<]*)</script>`).exec(html)![1]!) as { kongsi?: Kongsi };

const SIAP = fail();
const LAMAN = [
  ["check/index.html", "semak-data", "check/"], ["ms/check/index.html", "semak-data", "ms/check/"],
  ["check/watch/index.html", "pantau-data", "check/"], ["ms/check/watch/index.html", "pantau-data", "ms/check/"],
] as const;

/** The check page with one answer waiting, in a browser with or without a share sheet. */
async function semak(share?: (d: { text: string }) => Promise<void>, wujud = true) {
  const n: Record<string, Nod> = Object.fromEntries(["semak-data", "semak-borang", "semak-status", "semak-hasil", "semak-batal"].map((id) => [id, new Nod(id)]));
  n["semak-data"]!.textContent = JSON.stringify(blok(SIAP["check/index.html"]!, "semak-data"));
  const medan = new Nod("input");
  n["semak-borang"]!.anak = [medan, new Nod("button")];
  jalankan(["semak.js"], {
    document: { ...cipta, getElementById: (id: string) => n[id] ?? null, dispatchEvent: () => true }, CustomEvent: class {}, sessionStorage: stor({}),
    navigator: share ? { share } : {}, setTimeout, clearTimeout, setInterval, clearInterval,
    fetch: () => Promise.resolve({ ok: true, headers: new Headers(), json: () => Promise.resolve({ masa: "2026-12-23T03:10:09Z", semakan: { wujud, pertanyaan: 1, gagal: [] } }) }),
  });
  medan.value = DOMAIN;
  n["semak-borang"]!.cetus("submit");
  await new Promise((r) => setTimeout(r, 0));
  return n["semak-hasil"]!;
}
const kotak = (h: Nod) => h.anak.find((a) => a.className === "kongsi");
const seketika = () => new Promise((r) => setTimeout(r, 0));

describe("what Share sends", () => {
  it.each(LAMAN)("%s: a sentence that ends in the check page's own address, with no private link", (f, id, ke) => {
    const k = blok(SIAP[f]!, id).kongsi!;
    expect(k.teks.endsWith(` ${URL_AWAM}${ke}`)).toBe(true);
    expect(k.teks).not.toMatch(/#|watch\/|\{/);
    expect(k.teks.match(/https:/g)).toHaveLength(1);
    expect(k.wa_url).toBe(`https://wa.me/?text=${encodeURIComponent(k.teks)}`);
  });

  it("does not trip the zone guard when the public address sits in a watched zone, and exempts nothing else", () => {
    const dalam = (zon: string) => ({ ...CONTOH, sejarah: [...(CONTOH.sejarah ?? []), { masa: "2026-11-16T15:00:00Z", larian: "r", zon_id: "e".repeat(32), zon, selepas: { id: "2" } }] }) as Sumber;
    const k = { papan: { hari: 14, pautan_repo: "https://github.com/example/tabir", url_awam: URL_AWAM }, semak: { ...lalai.semak, aktif: true, mcp_papar: true } as KonfigSemakHalaman, pantau: PANTAU };
    expect(janaKeluaran(dalam("example.test"), k).length).toBeGreaterThan(10);
    expect(() => janaKeluaran(dalam("wa.me"), k)).toThrow(PapanBocor);
  });

  it("is not offered without a public address, nor on the dashboard's form", () => {
    const tanpa = fail({ url: "" });
    for (const [f, id] of LAMAN) expect(blok(tanpa[f]!, id).kongsi, f).toBeUndefined();
    expect(tanpa["check/watch/index.html"]).not.toContain('id="pantau-kongsi"');
    expect(blok(SIAP["index.html"]!, "semak-data").kongsi).toBeUndefined();
  });

  it("goes to the system's share sheet, and never carries the domain that was checked", async () => {
    const dihantar: { text: string }[] = [];
    const h = await semak(async (d) => { dihantar.push(d); });
    expect(h.textContent).toContain(DOMAIN);
    kotak(h)!.querySelector("button")!.tekan();
    expect(dihantar).toEqual([{ text: blok(SIAP["check/index.html"]!, "semak-data").kongsi!.teks }]);
    expect(JSON.stringify(dihantar)).not.toContain(DOMAIN);
  });

  it("is a WhatsApp link where there is no share sheet, and after one that fails, but not after one that was closed", async () => {
    const wa = (h: Nod) => kotak(h)!.querySelector("a")?.atribut.href;
    const teks = blok(SIAP["check/index.html"]!, "semak-data").kongsi!.teks;
    const pautan = `https://wa.me/?text=${encodeURIComponent(teks)}`;
    expect(wa(await semak())).toBe(pautan);
    for (const [name, jadi] of [["NotAllowedError", pautan], ["AbortError", undefined]] as const) {
      const h = await semak(() => Promise.reject(Object.assign(new Error("x"), { name })));
      kotak(h)!.querySelector("button")!.tekan();
      await seketika();
      expect(wa(h), name).toBe(jadi);
      expect(kotak(h)!.querySelector("button") === null, name).toBe(jadi !== undefined);
    }
  });

  it("is not offered for a name that does not exist", async () => {
    expect(kotak(await semak(undefined, false))).toBeUndefined();
  });
});

describe("files for programs", () => {
  it("sitemap.xml lists every page with its other language, and not the watch page", () => {
    const loc = [...SIAP["sitemap.xml"]!.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.replace(URL_AWAM, ""));
    expect(loc).toEqual(["", "ms/", "run/", "ms/run/", "check/", "ms/check/"]);
    expect(SIAP["sitemap.xml"]).not.toContain("watch");
    expect(SIAP["sitemap.xml"]!.match(/hreflang="ms" href="https:\/\/papan\.example\.test\/ms\/check\/"/g)).toHaveLength(2);
    expect(SIAP["robots.txt"]).toContain(`Sitemap: ${URL_AWAM}sitemap.xml`);
  });

  it("llms.txt links the check and its MCP address only while they are open, and never the watch page", () => {
    const l = SIAP["llms.txt"]!;
    expect(l).toMatch(/^# Tabir\n\n> /);
    expect(l).toContain(`](${URL_AWAM}check/)`);
    expect(l).toContain(`](${URL_AWAM}check/mcp)`);
    expect(l).toContain(`${lalai.semak.had.sejam_pelawat} checks an hour`);
    expect(l).not.toMatch(/watch\/|\{|llms\./);
    expect(fail({ semak: { mcp_papar: false } })["llms.txt"]).not.toContain("check/mcp");
    expect(fail({ semak: { aktif: false } })["llms.txt"]).not.toContain("check/");
  });

  it("are left out without a public address", () => {
    const tanpa = fail({ url: "" });
    expect([tanpa["llms.txt"], tanpa["sitemap.xml"]]).toEqual([undefined, undefined]);
    expect(tanpa["robots.txt"]).toBe("User-agent: *\nAllow: /\n");
  });
});
