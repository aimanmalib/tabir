// The hero counts every agent, one more for each domain watched for someone else, and the world seats them all; the
// walkthrough has its poster; the credit table names its columns in every cell, for the phone layout.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import lalai from "../../cli/lalai.json" with { type: "json" };
import { saizJpeg } from "../src/imej.ts";
import { janaHalaman, janaKeluaran, muatKamusPapan } from "../src/jana.ts";
import type { KonfigPantauHalaman } from "../src/halaman-pantau.ts";
import type { KonfigSemakHalaman } from "../src/halaman-semak.ts";
import type { Sumber } from "../src/model.ts";

const CONTOH = JSON.parse(readFileSync(new URL("../../contoh/papan-sumber.json", import.meta.url), "utf8")) as Sumber;
const LIMA: Sumber = { ...CONTOH, ejen: [...CONTOH.ejen, { peranan: "awam", did: `did:t3n:${"e".repeat(40)}` }] };
const SEMAK = { ...lalai.semak, aktif: true } as KonfigSemakHalaman;
const PANTAU = { ...lalai.pantau, papar: true } as KonfigPantauHalaman;
const jaga = (aktif: number) => ({ permintaan: aktif, aktif, did_sendiri: aktif, panggilan: 41, kredit: 4141, ujian: 2 });
const PAPAN = { hari: 14, pautan_repo: "https://github.com/example/tabir" };
const muka = (s: Sumber, pantau?: KonfigPantauHalaman, papan: object = {}) =>
  Object.fromEntries(janaHalaman(s, { papan: { ...PAPAN, ...papan }, semak: SEMAK, pantau }).map((h) => [h.fail, h.html]));
const ayat = (html: string) => /<p class="wira-ejen">([^<]*)</.exec(html)![1]!;
const ejenDunia = (html: string) =>
  (JSON.parse(/data-dunia="([^"]*)"/.exec(html)![1]!.replaceAll("&quot;", '"')) as { ejen: { p: string; n: number; b?: number }[] }).ejen;

describe("agents in the hero", () => {
  it("counts all five, says what they work on, and that each watched domain gets one more", () => {
    const m = muka(LIMA, PANTAU);
    expect(ayat(m["index.html"]!)).toMatch(/^5 agents work through Terminal 3 contracts: 4 on \d+ Cloudflare accounts and 1 on the public domain check\. Each watched domain gets one more of its own\.$/);
    expect(ayat(m["ms/index.html"]!)).toMatch(/^5 ejen .* 4 pada \d+ akaun Cloudflare dan 1 pada semakan domain awam\. Setiap domain yang dipantau/);
    expect(ejenDunia(m["index.html"]!).map((e) => e.p)).toEqual(["pengawal", "siasat", "interaktif", "deploy", "awam"]);
  });

  it("adds the agents of domains watched for other people, never our own tests", () => {
    const tiga = muka({ ...LIMA, pantau: jaga(3) }, PANTAU);
    expect(ayat(tiga["index.html"]!)).toContain("3 more each read one watched domain.");
    expect(tiga["index.html"]).toContain('<li class="ej-pantau"><span class="nama-ejen">domain watch</span> <span class="kiraan">3 agents, 41 calls</span></li>');
    expect(ejenDunia(tiga["index.html"]!).at(-1)).toEqual({ p: "pantau", n: 41, b: 3 });
    expect(tiga["index.html"]).toMatch(/aria-label="A pixel office\. 8 agents/);
    expect(ayat(muka({ ...LIMA, pantau: jaga(1) }, PANTAU)["ms/index.html"]!)).toContain("Satu lagi membaca domain yang dipantau.");
    expect(ejenDunia(muka({ ...LIMA, pantau: jaga(0) }, PANTAU)["index.html"]!)).toHaveLength(5);
  });

  it("does not speak of watches while the pages do not offer them, nor of the public check before it is set up", () => {
    expect(ayat(muka(LIMA)["index.html"]!)).toMatch(/domain check\.$/);
    expect(ayat(muka(CONTOH)["index.html"]!)).toMatch(/^4 agents read \d+ Cloudflare accounts through a Terminal 3 contract\.$/);
  });
});

/** Draws one still frame on a recording canvas; a colour is its custom property's name. */
function lukis(ejen: object[]): { c: string; x: number; y: number; l: number; t: number }[] {
  const petak: { c: string; x: number; y: number; l: number; t: number }[] = [];
  const ctx = { fillStyle: "", clearRect() {}, setTransform() {}, fillRect(x: number, y: number, l: number, t: number) { petak.push({ c: ctx.fillStyle, x, y, l, t }); } };
  const kanvas = { getContext: () => ctx, clientWidth: 192, width: 0, height: 0, getAttribute: () => JSON.stringify({ ejen, zon: 5, nafi: 0 }) };
  const matchMedia = () => ({ matches: true });
  runInNewContext(readFileSync(new URL("../src/dunia.js", import.meta.url), "utf8"), {
    document: { getElementById: () => kanvas, addEventListener() {}, documentElement: {} }, matchMedia,
    window: { matchMedia, addEventListener() {} }, getComputedStyle: () => ({ getPropertyValue: (k: string) => k }),
  });
  return petak;
}

describe("the pixel world", () => {
  const LIMA_EJEN = ["pengawal", "siasat", "interaktif", "deploy", "awam"].map((p) => ({ p, n: 3 }));

  it("draws every agent at a desk inside the office, with one lamp for each watched domain", () => {
    const petak = lukis([...LIMA_EJEN, { p: "pantau", n: 9, b: 3 }]);
    for (const p of ["pengawal", "siasat", "interaktif", "deploy", "awam", "pantau"]) {
      const orang = petak.filter((x) => x.c === `--ej-${p}`);
      expect(orang.length, p).toBeGreaterThan(20);
      expect(Math.max(...orang.map((x) => x.x + x.l)), p).toBeLessThan(80);
      expect(Math.max(...orang.map((x) => x.y + x.t)), p).toBeLessThanOrEqual(104);
    }
    expect(petak.filter((x) => x.c === "--ej-pantau" && x.l === 2 && x.t === 2)).toHaveLength(3);
    expect(petak.filter((x) => x.c === "--dakwat" && x.l === 24 && x.t === 2)).toHaveLength(6);
  });

  it("keeps its lamps under the desk when more domains are watched than fit", () => {
    expect(lukis([...LIMA_EJEN, { p: "pantau", n: 9, b: 40 }]).filter((x) => x.c === "--ej-pantau" && x.l === 2 && x.t === 2)).toHaveLength(14);
  });
});

describe("the walkthrough's poster", () => {
  // The smallest header that says 640 x 360: start of image, one APP0 segment, a frame header.
  const JPEG = Buffer.from("ffd8ffe000040000ffc0000b080168028001011100ffd9", "hex");
  const video = { url: "https://video.example.test/w", tempoh: "64 s" };
  const denganFail = <T>(isi: Buffer, buat: (f: string) => T): T => {
    const folder = mkdtempSync(join(tmpdir(), "tabir-poster-"));
    try {
      writeFileSync(join(folder, "p.jpg"), isi);
      return buat(join(folder, "p.jpg"));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  };

  it("is published beside the pages and shown with its size, in one link with the button", () => {
    denganFail(JPEG, (poster) => {
      const k = { papan: { ...PAPAN, video: { ...video, poster } } };
      const m = Object.fromEntries(janaKeluaran(CONTOH, k).map((f) => [f.fail, f.isi]));
      expect(m["video.jpg"]).toEqual(JPEG);
      expect(String(m["index.html"])).toMatch(/<a class="video-poster" href="https:\/\/video\.example\.test\/w"><img src="video\.jpg\?v=[0-9a-f]{8}" width="640" height="360" alt=""/);
      expect(String(m["ms/index.html"])).toContain('<img src="../video.jpg?v=');
      expect(String(m["index.html"])).toContain("Watch the walkthrough (64 s)</span>");
    });
  });

  it("is left out without a file, and anything but a JPEG stops the build", () => {
    expect(janaKeluaran(CONTOH, { papan: { ...PAPAN, video } }).map((f) => f.fail)).not.toContain("video.jpg");
    expect(muka(CONTOH, undefined, { video: { ...video, tempoh: "" } })["index.html"]).toContain('<a class="butang" href="https://video.example.test/w">Watch the walkthrough</a>');
    for (const isi of [Buffer.from("GIF89a, not a photo"), JPEG.subarray(0, 9), Buffer.concat([Buffer.from("8950", "hex"), JPEG.subarray(2)]), Buffer.alloc(0)]) expect(() => saizJpeg(isi)).toThrow(/JPEG/);
  });
});

describe("the credit table on a phone", () => {
  it("names the column in every cell, in both languages", () => {
    for (const [f, b] of [["index.html", "en"], ["ms/index.html", "ms"]] as const) {
      const k = muatKamusPapan(b);
      const baris = [...muka(LIMA)[f]!.matchAll(/<tr role="row" class="ej-[a-z]+">(.*?)<\/tr>/g)];
      expect(baris).toHaveLength(5);
      for (const r of baris) expect([...r[1]!.matchAll(/data-lajur="([^"]*)"/g)].map((x) => x[1])).toEqual([k["kredit.panggilan"], k["kredit.anggaran"], k["kredit.dipindah"]]);
    }
  });
});
