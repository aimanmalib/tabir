// The published folder: pages, data.json, icon, share image and robots.txt, written atomically;
// share-card meta tags; the identity, credit and self-check lines; and no live page without Terminal 3 data.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jalanProses, janaHalaman, janaKeluaran, muatKamusPapan, saizPng, semakAdaData, TiadaDataT3, tulis, urlAwam } from "../src/jana.ts";
import { PapanBocor } from "../src/kawal.ts";
import type { Sumber } from "../src/model.ts";

const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const ZON = "kedai.example.test";
const URL_AWAM = "https://papan.example.test/";

function sumber(): Sumber {
  return {
    dijana: "2026-11-16T16:20:00Z",
    ejen: [{ peranan: "pengawal", did: did("a") }],
    guna: [{ hari: "2026-11-16", peranan: "pengawal", ejen: did("a"), fungsi: "cf-baca", jumlah: 12, dinafikan: 1, ralat: 0 }],
    larian: [{ masa: "2026-11-16T15:00:00Z", status: "ok", zon: 5 }],
    sejarah: [{ masa: "2026-11-16T15:00:00Z", larian: "r", zon_id: "f".repeat(32), zon: ZON, selepas: { id: "1" } }],
    periksa: { masa: "2026-11-16T15:00:00Z", padanan: 0 },
    akaun: 2,
    kekerapan: { dns_minit: 60, tetapan_jam: 6 },
    identiti: { org: did("c"), penyewa: did("d") },
    kredit: { baki: 12307.8, masa: "2026-11-16T15:00:00Z" },
    terakhir: { seq_no: 4821, masa: "2026-11-16T15:59:00Z" },
  };
}
const konfig = (url_awam = "") => ({
  papan: { hari: 3, pautan_repo: "https://github.com/example/tabir", url_awam, kos_baca: { kredit: 41, diukur: "2026-11-15" } },
});

let tmp: string;
beforeEach(() => (tmp = mkdtempSync(join(tmpdir(), "tabir-terbit-"))));
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe("published folder", () => {
  it("holds both pages, the counts, a real icon, a share image under 300 KB and an open robots.txt", () => {
    const fail = janaKeluaran(sumber(), konfig(URL_AWAM));
    expect(fail.map((f) => f.fail)).toEqual(["favicon.svg", "og.png", "kad.png", "kad-semak-en.png", "kad-semak-ms.png", "robots.txt", "llms.txt", "sitemap.xml", "data.json", "index.html", "ms/index.html", "run/index.html", "ms/run/index.html", "check/index.html", "ms/check/index.html", "check/watch/index.html", "ms/check/watch/index.html", "404.html", "ms/404.html"]);
    const isi = Object.fromEntries(fail.map((f) => [f.fail, f.isi]));
    expect(String(isi["favicon.svg"])).toMatch(/^<svg/);
    const png = isi["og.png"] as Buffer;
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(png.length).toBeLessThan(300 * 1024);
    const kad = ["kad.png", "kad-semak-en.png", "kad-semak-ms.png"].map((f) => isi[f] as Buffer);
    for (const k of kad) {
      expect(saizPng(k)).toEqual({ lebar: 1200, tinggi: 630 });
      expect(k.length).toBeLessThan(300 * 1024);
    }
    expect(new Set(kad.map((k) => k.toString("base64"))).size).toBe(3);
    expect(isi["robots.txt"]).not.toMatch(/Disallow:\s*\//);
    const data = JSON.parse(String(isi["data.json"])) as Record<string, unknown>;
    expect(data).toMatchObject({ contoh: false, zon: 5, akaun: 2, dinafikan: 1, terakhir: { seq_no: 4821 } });
    expect(data.kredit).toEqual({ baki: 12307, masa: "2026-11-16T15:00:00Z", kos: 41, diukur: "2026-11-15" });
    for (const f of fail) expect(String(f.isi).includes(ZON), f.fail).toBe(false);
  });

  it("refuses the whole folder when a zone name reaches data.json (mutant source)", () => {
    const s = sumber();
    s.terakhir = { seq_no: 1, masa: ZON };
    expect(() => janaKeluaran(s, konfig())).toThrow(PapanBocor);
  });

  it("is written through a scratch folder that is gone afterwards, pages replaced in place", () => {
    const keluar = join(tmp, "keluar");
    tulis(janaKeluaran(sumber(), konfig()), keluar);
    const sebelum = statSync(keluar).ino;
    tulis(janaKeluaran(sumber(), konfig()), keluar);
    expect(statSync(keluar).ino).toBe(sebelum);
    expect(readdirSync(keluar).sort()).toEqual(["404.html", "check", "data.json", "favicon.svg", "index.html", "kad-semak-en.png", "kad-semak-ms.png", "kad.png", "ms", "og.png", "robots.txt", "run"]);
    expect(readdirSync(join(keluar, "ms")).sort()).toEqual(["404.html", "check", "index.html", "run"]);
  });

  it("carries the MCP Registry proof only while a public key is set, and takes the served copy away with the key", () => {
    const kunci = Buffer.alloc(32, 7).toString("base64");
    const dengan = (mcp_registry_kunci: string) => janaKeluaran(sumber(), { papan: { ...konfig().papan, mcp_registry_kunci } });
    const keluar = join(tmp, "bukti");
    const fail = join(keluar, ".well-known", "mcp-registry-auth");
    tulis(dengan(kunci), keluar);
    expect(readFileSync(fail, "utf8")).toBe(`v=MCPv1; k=ed25519; p=${kunci}\n`);
    tulis(dengan(""), keluar);
    expect(existsSync(fail)).toBe(false);
    for (const salah of ["07".repeat(32), Buffer.alloc(48, 7).toString("base64"), `${kunci}\nv=MCPv1`]) expect(() => dengan(salah), salah).toThrow("mcp_registry_kunci");
  });
});

describe("share card", () => {
  it("has a title, a card type and an icon relative to each page, and no image without a public address", () => {
    const [en, ms] = janaHalaman(sumber(), konfig());
    for (const h of [en, ms]) {
      expect(h?.html).toMatch(/<meta property="og:title" content="[^"]+">/);
      expect(h?.html).toContain('<meta name="twitter:card" content="summary">');
      expect(h?.html).not.toContain("og:image");
    }
    expect(en?.html).toContain('<link rel="icon" href="favicon.svg"');
    expect(ms?.html).toContain('<link rel="icon" href="../favicon.svg"');
  });

  it("points og:image at the absolute public address, even when that address sits in a watched zone", () => {
    const s = sumber();
    s.sejarah!.push({ masa: "2026-11-16T15:00:00Z", larian: "r", zon_id: "e".repeat(32), zon: "example.test", selepas: { id: "2" } });
    const [en, ms] = janaHalaman(s, konfig(URL_AWAM));
    expect(en?.html).toContain(`<meta property="og:image" content="${URL_AWAM}kad.png">`);
    for (const h of [en, ms]) {
      expect(h?.html).toContain('<meta name="twitter:card" content="summary_large_image">');
      expect(h?.html).toContain('<meta property="og:image:width" content="1200">');
      expect(h?.html).toContain('<meta property="og:image:height" content="630">');
      expect(h?.html).toContain(`<meta name="twitter:image" content="${URL_AWAM}kad.png">`);
    }
    expect(ms?.html).toContain(`<meta property="og:url" content="${URL_AWAM}ms/">`);
    // A link to the check shows the check's own card, in the page's language, with its own description.
    const semua = Object.fromEntries(janaHalaman(s, konfig(URL_AWAM)).map((h) => [h.fail, h.html]));
    for (const [f, b, alt] of [["check/index.html", "en", "A domain check by tabir"], ["ms/check/index.html", "ms", "Semakan domain oleh tabir"]] as const) {
      for (const m of ['property="og:image"', 'name="twitter:image"']) expect(semua[f]).toContain(`<meta ${m} content="${URL_AWAM}kad-semak-${b}.png">`);
      expect(semua[f]).toContain(`<meta property="og:image:alt" content="${alt}`);
    }
    // The exemption is the configured address only: the zone anywhere else on the page is still refused.
    s.ejen[0]!.peranan = "example.test";
    expect(() => janaHalaman(s, konfig(URL_AWAM))).toThrow(PapanBocor);
  });

  it("reads the share image size from its PNG header and refuses anything else", () => {
    expect(() => saizPng(Buffer.from("GIF89a not a png at all"))).toThrow(/not a PNG/);
  });

  it("accepts only an https address and adds the trailing slash", () => {
    expect(urlAwam(konfig("https://a.example.test"))).toBe("https://a.example.test/");
    expect(() => urlAwam(konfig("http://a.example.test/"))).toThrow(/https/);
    expect(urlAwam(konfig(""))).toBe("");
  });
});

describe("page content from Terminal 3", () => {
  const en = muatKamusPapan("en");
  const [h] = janaHalaman(sumber(), konfig());

  it("lists the organisation and tenant DIDs before the agents", () => {
    const senarai = h?.html.match(/<ul class="senarai-ejen">[\s\S]*?<\/ul>/)?.[0] ?? "";
    expect(senarai.indexOf(en["identiti.org"]!)).toBeGreaterThan(0);
    expect(senarai.indexOf(en["identiti.penyewa"]!)).toBeGreaterThan(senarai.indexOf(en["identiti.org"]!));
    expect(senarai).toContain("did:t3n:cccccc…cccc");
    expect(senarai).toContain("did:t3n:dddddd…dddd");
  });

  it("shows the measured cost of a read, the tenant balance and the newest sequence number", () => {
    expect(h?.html).toContain(en["fakta.kos"]);
    expect(h?.html).toMatch(/<dd class="angka">41<\/dd>/);
    expect(h?.html).toMatch(/<dd class="angka">12,307<\/dd>/);
    expect(h?.html).toContain("#4821");
    expect(h?.html).toContain("<code>tabir log</code>");
    expect(h?.html).toContain('<a href="data.json">data.json</a>');
  });
});

describe("a live page without Terminal 3 data", () => {
  const en = muatKamusPapan("en");

  it("is refused, while the sample still builds", () => {
    expect(() => semakAdaData({ ...sumber(), guna: null })).toThrow(TiadaDataT3);
    expect(() => semakAdaData({ ...sumber(), ejen: [] })).toThrow(TiadaDataT3);
    expect(() => semakAdaData({ ...sumber(), guna: null, contoh: true })).not.toThrow();
  });

  it("fails loudly from the command line and writes nothing", async () => {
    writeFileSync(join(tmp, "s.json"), JSON.stringify({ ...sumber(), guna: null }));
    const ralat: string[] = [];
    const err = vi.spyOn(process.stderr, "write").mockImplementation((c) => (ralat.push(String(c)), true));
    try {
      const env = { HOME: tmp, TABIR_KONFIG: join(tmp, "tiada.json"), TABIR_BAHASA: "en" };
      expect(await jalanProses(["--sumber", join(tmp, "s.json"), "--keluar", join(tmp, "out")], env)).toBe(1);
      expect(ralat.join("")).toBe(`${en["jana.tiada_t3"]}\n`);
      expect(existsSync(join(tmp, "out"))).toBe(false);
    } finally {
      err.mockRestore();
    }
  });
});
