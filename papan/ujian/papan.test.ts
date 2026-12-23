import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { margKiri, svgCarta } from "../src/carta.ts";
import { jalanProses, janaHalaman, muatKamusPapan, tandaJenama } from "../src/jana.ts";
import { jenisBocor, PapanBocor, semakData } from "../src/kawal.ts";
import { kumpul, senaraiHari, type Sumber } from "../src/model.ts";

const CONTOH = new URL("../../contoh/papan-sumber.json", import.meta.url);
const KONFIG = { papan: { hari: 14, keluaran: "", pautan_repo: "https://github.com/example/tabir", had_log: 100 } };
const sumber = (): Sumber => JSON.parse(readFileSync(CONTOH, "utf8")) as Sumber;

// A small frozen source, so the counts below do not depend on the bundled sample.
function kecil(): Sumber {
  const did = (c: string) => `did:t3n:${c.repeat(40)}`;
  const tukar = (h: string, z: string, id: string) => ({
    masa: `${h}T03:17:00Z`, larian: `${h}T03:17:00Z`, akaun: "utama", zon_id: "f".repeat(32), zon: z,
    mesti_kelabu: false, jenis: "ditambah", medan: [], sebelum: null, selepas: { id },
  });
  const kep = (h: string, z: string, id: string, keputusan: string) => ({
    baris: "keputusan", larian: `${h}T03:17:00Z`, zon_id: "f".repeat(32), rekod_id: id, zon: z, akaun: "utama",
    masa_kesan: "", masa_keputusan: "", saat: 30, status: "ok", keputusan,
  });
  return {
    dijana: "2026-11-16T16:20:00Z",
    ejen: [{ peranan: "pengawal", did: did("a") }, { peranan: "siasat", did: did("b") }],
    guna: [
      { hari: "2026-11-15", peranan: "pengawal", ejen: did("a"), fungsi: "cf-baca", jumlah: 40, dinafikan: 0, ralat: 0 },
      { hari: "2026-11-16", peranan: "pengawal", ejen: did("a"), fungsi: "cf-baca", jumlah: 20, dinafikan: 0, ralat: 1 },
      { hari: "2026-11-16", peranan: "pengawal", ejen: did("a"), fungsi: "cf-purge-url", jumlah: 1, dinafikan: 1, ralat: 0 },
      { hari: "2026-11-16", peranan: "siasat", ejen: did("b"), fungsi: "cf-baca", jumlah: 7, dinafikan: 0, ralat: 0 },
      { hari: "2026-10-01", peranan: "siasat", ejen: did("b"), fungsi: "cf-baca", jumlah: 99, dinafikan: 3, ralat: 0 },
    ],
    larian: [
      { masa: "2026-11-16T14:17:40Z", status: "ok", zon: 5 },
      { masa: "2026-11-16T15:17:40Z", status: "gagal", zon: 0 },
      { masa: "2026-11-16T15:30:00Z", status: "dilangkau", zon: 0 },
    ],
    sejarah: [
      tukar("2026-11-15", "kedai.example.test", "r1"), kep("2026-11-15", "kedai.example.test", "r1", "dijangka"),
      tukar("2026-11-16", "kedai.example.test", "r2"), kep("2026-11-16", "kedai.example.test", "r2", "mencurigakan"),
      tukar("2026-11-16", "blog.example.test", "r3"),
      tukar("2026-10-01", "blog.example.test", "r4"),
    ],
    periksa: { masa: "2026-11-16T15:17:52Z", padanan: 0 },
    akaun: 2,
    kekerapan: { dns_minit: 60, tetapan_jam: 6 },
  };
}

describe("dashboard counts", () => {
  it("lists the window days oldest first", () => {
    expect(senaraiHari("2026-11-16T16:20:00Z", 3)).toEqual(["2026-11-14", "2026-11-15", "2026-11-16"]);
  });

  it("sums calls per role per day inside the window only", () => {
    const d = kumpul(kecil(), 3);
    expect(d.guna).toEqual([{ peranan: "pengawal", sehari: [0, 40, 21] }, { peranan: "siasat", sehari: [0, 0, 7] }]);
    expect(d.dinafikanSehari).toEqual([0, 0, 1]);
    expect(d.dinafikan).toBe(1);
    expect(d.ejen.map((e) => e.jumlah)).toEqual([61, 7]);
    expect(d.ejen[0]?.did).toMatch(/^did:t3n:a{6}…a{4}$/);
  });

  it("takes zones from the last run that listed them and status from the last attempted one", () => {
    const d = kumpul(kecil(), 3);
    expect(d.zon).toBe(5);
    const s = kecil();
    s.larian!.push({ masa: "2026-11-16T16:00:00Z", status: "gagal", zon: 9 });
    expect(kumpul(s, 3).zon).toBe(9);
    expect(d.larianTerakhir).toEqual({ masa: "2026-11-16T15:17:40Z", status: "gagal" });
  });

  it("matches each change to its triage verdict; unmatched changes count as not judged", () => {
    expect(kumpul(kecil(), 3).perubahan).toEqual({ jumlah: 3, dijangka: 1, perlu_semak: 0, mencurigakan: 1, belum: 1 });
  });

  it("keeps a missing source as null rather than zero", () => {
    const s = { ...kecil(), guna: null, larian: null, sejarah: null, periksa: null, akaun: null };
    const d = kumpul(s, 3);
    expect([d.guna, d.dinafikan, d.zon, d.larianTerakhir, d.perubahan, d.akaun]).toEqual([null, null, null, null, null, null]);
    const [en] = janaHalaman(s, KONFIG);
    expect(en?.html).toContain(muatKamusPapan("en")["fakta.tiada"]);
    expect(en?.html).toContain(muatKamusPapan("en")["wira.belum"]);
  });

  it("counts zero changes when a run compared in the window and no change was ever written", () => {
    const tiada = { jumlah: 0, dijangka: 0, perlu_semak: 0, mencurigakan: 0, belum: 0 };
    const lari = (status: "ok" | "asas" | "gagal", masa = "2026-11-16T15:00:00Z") => kumpul({ ...kecil(), sejarah: null, larian: [{ masa, status, zon: 5 }] }, 3).perubahan;
    expect(lari("ok")).toEqual(tiada);
    // A baseline or failed run compared nothing, and a run before the window says nothing about it.
    expect([lari("asas"), lari("gagal"), lari("ok", "2026-11-01T15:00:00Z")]).toEqual([null, null, null]);
  });
});

describe("leak guard", () => {
  it("recognises hostnames, IPs and given zone names, and lets DIDs, times and counts through", () => {
    expect(jenisBocor("shop.example.test", [])).toBe("hos");
    expect(jenisBocor("origin 203.0.113.9", [])).toBe("ip");
    expect(jenisBocor("2001:db8::1", [])).toBe("ip");
    expect(jenisBocor("Kedai", ["kedai"])).toBe("zon");
    for (const ok of ["did:t3n:fe5eaa…0f40", "2026-11-16T16:20:00.000Z", "1,012", "16 Nov", "e.g. counts"]) {
      expect(jenisBocor(ok, []), ok).toBeNull();
    }
  });

  it("names the field but never echoes the value", () => {
    try {
      semakData({ a: ["ok", "10.0.0.1"] }, []);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(PapanBocor);
      expect((e as Error).message).toBe("dashboard refused: ip found in data.a[1]");
    }
  });

  it("refuses to build when a zone name reaches the page data (mutant source)", () => {
    const s = kecil();
    s.ejen[0]!.peranan = "kedai.example.test";
    expect(() => janaHalaman(s, KONFIG)).toThrow(PapanBocor);
  });

  it("refuses when a zone name from the records would reach the page through any field", () => {
    const s = kecil();
    s.ejen[1]!.peranan = "blog"; // a word that is only part of a zone name is allowed
    expect(() => janaHalaman(s, KONFIG)).not.toThrow();
    s.ejen[1]!.peranan = "BLOG.EXAMPLE.TEST";
    expect(() => janaHalaman(s, KONFIG)).toThrow(/zon found in data\.ejen\[1\]\.peranan/);
  });

  it("builds both pages from the sample with no zone name, host or IP in them", () => {
    const s = sumber();
    const halaman = janaHalaman(s, KONFIG);
    expect(halaman.map((h) => h.fail)).toEqual(["index.html", "ms/index.html", "run/index.html", "ms/run/index.html", "check/index.html", "ms/check/index.html", "check/watch/index.html", "ms/check/watch/index.html", "404.html", "ms/404.html"]);
    const zon = new Set((s.sejarah ?? []).map((b) => String(b.zon)));
    expect(zon.size).toBeGreaterThan(0);
    for (const h of halaman) {
      for (const z of zon) expect(h.html.includes(z), `${h.fail} ${z}`).toBe(false);
      expect(h.html).not.toMatch(/example\.test/);
      expect(h.html).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
    }
  });
});

describe("pages", () => {
  const [en, ms] = janaHalaman(kecil(), KONFIG);

  it("set the language, link to each other and load nothing from outside", () => {
    expect(en?.html).toMatch(/<html lang="en">/);
    expect(ms?.html).toMatch(/<html lang="ms">/);
    expect(en?.html).toContain('href="ms/"');
    expect(ms?.html).toContain('href="../"');
    for (const h of [en, ms]) {
      expect(h?.html).not.toMatch(/<script[^>]+src=|<link[^>]+stylesheet|@import|url\(\s*["']?https?:/i);
      const luar = [...(h?.html ?? "").matchAll(/(?:href|src)="(https?:[^"]+)"/g)].map((m) => m[1]);
      expect(luar).toEqual([KONFIG.papan.pautan_repo]);
    }
  });

  it("show the brand mark inline in the header, before the name and hidden from screen readers", () => {
    for (const h of [en, ms]) {
      const kepala = h?.html.match(/<header class="kepala">[\s\S]*?<\/header>/)?.[0] ?? "";
      expect(kepala).toMatch(/<p class="jenama"><a href="\.\/"><svg class="tanda" viewBox="[^"]+" aria-hidden="true" focusable="false">[\s\S]*<\/svg><span>tabir<\/span><\/a><\/p>/);
      expect(kepala.match(/<svg\b[^>]*>/)?.[0]).not.toMatch(/xmlns=|width=|height=/);
    }
  });

  it("refuse a brand mark that could run script or load anything", () => {
    expect(() => tandaJenama('<svg viewBox="0 0 1 1"><script>x()</script></svg>')).toThrow(/logo\.svg/);
    expect(() => tandaJenama('<svg viewBox="0 0 1 1" onload="x()"></svg>')).toThrow(/logo\.svg/);
    expect(() => tandaJenama('<svg viewBox="0 0 1 1"><image href="a.png"/></svg>')).toThrow(/logo\.svg/);
    expect(() => tandaJenama("<p>no svg</p>")).toThrow(/logo\.svg/);
  });

  it("take every visible sentence from the language file", () => {
    const k = muatKamusPapan("ms");
    expect(ms?.html).toContain(k["wira.sifar"]);
    expect(ms?.html).toContain(k["kaedah.sebenar"]);
    expect(en?.html).not.toContain(k["kaedah.sebenar"]);
  });

  it("show the sample notice only for sample data", () => {
    const nota = muatKamusPapan("en")["contoh"]!;
    expect(en?.html).not.toContain(nota);
    expect(janaHalaman(sumber(), KONFIG)[0]?.html).toContain(nota);
  });

  it("escape text that comes from the sources", () => {
    const s = kecil();
    s.ejen[0]!.peranan = "<b>x</b>";
    const [h] = janaHalaman(s, KONFIG);
    expect(h?.html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(h?.html).not.toContain("<b>x</b>");
  });

  it("draw the chart as inline SVG with a text label and a table equivalent", () => {
    expect(en?.html).toMatch(/<svg class="carta"[^>]*role="img"[^>]*aria-label="[^"]+"/);
    expect(en?.html).toContain("<table>");
    expect(en?.html).toMatch(/class="titik-nafi"/);
  });
});

describe("layout guards", () => {
  const css = readFileSync(new URL("../src/gaya.css", import.meta.url), "utf8");

  it("give the run status the smaller text style, and never break a big value inside a word", () => {
    const [h] = janaHalaman(kecil(), KONFIG);
    const k = muatKamusPapan("en");
    const status = Object.keys(k).filter((x) => x.startsWith("larian.")).map((x) => k[x]);
    const m = h?.html.match(/<dd class="angka teks">([^<]+)<\/dd>/);
    expect(status).toContain(m?.[1]);
    expect(h?.html).toMatch(/<dd class="angka">\d/);
    expect(css).toMatch(/\.fakta \.angka \{[^}]*overflow-wrap: normal/);
    expect(css).toMatch(/\.fakta \.angka\.teks \{[^}]*font-size:/);
  });

  it("keep the axis labels clear of the first bar however many digits they have", () => {
    for (const n of [7, 40, 1000, 20000, 500000]) {
      const s = kecil();
      s.guna = [{ ...s.guna![0]!, hari: "2026-11-16", jumlah: n }];
      const d = kumpul(s, 14);
      const svg = svgCarta(d, { label: "x", labelHari: (x) => x, dinafikan: "x" });
      const kiri = margKiri(n);
      const label = [...svg.matchAll(/<text class="nilai-paksi" x="([\d.]+)" text-anchor="end"[^>]*>(\d+)</g)];
      expect(label.length).toBe(2);
      for (const [, x, teks] of label) {
        expect(Number(x)).toBeLessThan(kiri);
        expect(Number(x) - teks!.length * 16).toBeGreaterThanOrEqual(0);
      }
      const bar = [...svg.matchAll(/<rect [^>]* x="([\d.]+)"/g)].map((m) => Number(m[1]));
      expect(Math.min(...bar)).toBeGreaterThan(kiri);
    }
  });
});

describe("generator messages", () => {
  const tangkap = async (argv: string[], env: NodeJS.ProcessEnv) => {
    const ralat: string[] = [];
    const spy = vi.spyOn(process.stderr, "write").mockImplementation((c) => (ralat.push(String(c)), true));
    try {
      return { rc: await jalanProses(argv, env), ralat: ralat.join("") };
    } finally {
      spy.mockRestore();
    }
  };

  it("come from the language file in the chosen language", async () => {
    const ms = muatKamusPapan("ms");
    const r = await tangkap([], { TABIR_BAHASA: "ms" });
    expect(r.rc).toBe(2);
    expect(r.ralat).toBe(`${ms["jana.guna"]!.replace("{skrip}", "jana.js")}\n`);
  });

  it("explain a refused build in words and write nothing", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "tabir-papan-"));
    try {
      const s = kecil();
      s.ejen[0]!.peranan = "10.2.3.4";
      writeFileSync(join(tmp, "s.json"), JSON.stringify(s));
      const env = { HOME: tmp, TABIR_KONFIG: join(tmp, "tiada.json"), TABIR_BAHASA: "en" };
      const r = await tangkap(["--sumber", join(tmp, "s.json"), "--keluar", join(tmp, "out")], env);
      const en = muatKamusPapan("en");
      expect(r.rc).toBe(1);
      expect(r.ralat).toContain(en["jana.jenis_ip"]);
      expect(r.ralat.startsWith(en["jana.ditolak"]!.split("{")[0]!)).toBe(true);
      expect(r.ralat).not.toContain("10.2.3.4");
      expect(existsSync(join(tmp, "out"))).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("language files", () => {
  it("have the same keys and placeholders", () => {
    const en = muatKamusPapan("en");
    const ms = muatKamusPapan("ms");
    expect(Object.keys(ms).sort()).toEqual(Object.keys(en).sort());
    const p = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of Object.keys(en)) expect(p(ms[k] ?? ""), k).toEqual(p(en[k] ?? ""));
  });
});
