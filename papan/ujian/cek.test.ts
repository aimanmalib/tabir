// The public check on the published pages (ADR-0023, S5b): /check/ and /ms/check/, the form in the dashboard hero,
// and the browser script that posts the name. The name never goes into an address; answers are plain sentences from
// the language files; receipts are a log number and a time; the form is gone while the check is switched off.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import lalai from "../../cli/lalai.json" with { type: "json" };
import type { SemakRespons } from "../../cli/src/klien.ts";
import type { KonfigSemakHalaman } from "../src/halaman-semak.ts";
import { janaHalaman, muatKamusPapan } from "../src/jana.ts";
import type { Sumber } from "../src/model.ts";

const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const SKRIP = readFileSync(new URL("../src/semak.js", import.meta.url), "utf8");

interface Baris { kunci: string; keadaan: string; ayat: string; butir: { teks: string; tanda?: string }[] }
interface Klien {
  isi: (t: string, n: Record<string, unknown>) => string;
  bersih: (s: string) => string;
  dalamJulat: (ip: string, julat: string[]) => boolean;
  tafsir: (s: unknown, teks: Record<string, string>, julat: string[]) => Baris[];
  hantar: (api: string, domain: string, bahasa: string, teks: Record<string, string>, ambil: unknown, ms?: number) =>
    Promise<{ ok: boolean; mesej?: string; kod?: string; jawapan?: unknown }>;
}
/** The browser script run on its own, with no document: only its pure parts are reachable. */
function klien(): Klien {
  const ctx: { TabirSemak?: Klien } = {};
  runInNewContext(SKRIP, ctx);
  return ctx.TabirSemak!;
}

function sumber(semak: Sumber["semak"] = undefined): Sumber {
  return {
    dijana: "2026-11-16T16:20:00Z",
    ejen: [{ peranan: "pengawal", did: did("a") }, { peranan: "awam", did: did("e") }],
    guna: [{ hari: "2026-11-16", peranan: "pengawal", ejen: did("a"), fungsi: "cf-baca", jumlah: 12, dinafikan: 0, ralat: 0 }],
    larian: [{ masa: "2026-11-16T15:00:00Z", status: "ok", zon: 5 }],
    sejarah: [],
    periksa: { masa: "2026-11-16T15:00:00Z", padanan: 0 },
    akaun: 2,
    kekerapan: { dns_minit: 60, tetapan_jam: 6 },
    identiti: { org: did("c"), penyewa: did("d") },
    kredit: { baki: 100, masa: "2026-11-16T15:00:00Z" },
    terakhir: { seq_no: 7, masa: "2026-11-16T15:59:00Z" },
    ...(semak ? { semak } : {}),
  };
}
const DATA_SEMAK = {
  data: {
    mula: "2026-11-15", semakan: 12, pelawat: 5, web: 7, mcp: 3, sebelum: 2, sebelum_hingga: "2026-11-15", ujian: 3,
    baris: [{ seq_no: 9041, masa: "2026-11-16T16:01:00Z" }, { seq_no: 8990, masa: "2026-11-16T09:12:00Z" }],
    kos: { kredit: 101, diukur: "2026-11-15" },
  },
  dana: 5000,
};
const SEMAK: KonfigSemakHalaman = { ...lalai.semak, aktif: true } as KonfigSemakHalaman;
const muka = (semak?: KonfigSemakHalaman, s = sumber(DATA_SEMAK)) =>
  Object.fromEntries(janaHalaman(s, { papan: { hari: 3, pautan_repo: "https://github.com/example/tabir" }, semak }).map((h) => [h.fail, h.html]));

function dataBlok(html: string): { api: string; ke?: string; bahasa: string; masa_ms: number; julat: string[]; teks: Record<string, string> } {
  const m = /<script type="application\/json" id="semak-data">([^<]*)<\/script>/.exec(html);
  expect(m).not.toBeNull();
  return JSON.parse(m![1]!);
}

describe("check pages", () => {
  it("exist in English and Malay, link to each other and back to the dashboard", () => {
    const m = muka(SEMAK);
    expect(m["check/index.html"]).toContain('<html lang="en">');
    expect(m["check/index.html"]).toContain("<h1>Can someone send email as your domain?</h1>");
    expect(m["ms/check/index.html"]).toContain("<h1>Bolehkah orang lain hantar e-mel guna nama domain anda?</h1>");
    expect(m["check/index.html"]).toContain('hreflang="ms" lang="ms"');
    expect(m["check/index.html"]).toContain('href="../ms/check/"');
    expect(m["ms/check/index.html"]).toContain('href="../../check/"');
    expect(m["check/index.html"]).toContain('<a href="../"><span class="panjang">Live dashboard</span>');
    // Both post to the one service path, whatever the page's depth.
    expect(dataBlok(m["check/index.html"]!).api).toBe("../check/api");
    expect(dataBlok(m["ms/check/index.html"]!).api).toBe("../../check/api");
  });

  it("never lets the name into an address: no action, no field name, a POST body only", () => {
    const m = muka(SEMAK);
    for (const f of ["index.html", "ms/index.html", "check/index.html", "ms/check/index.html"]) {
      const html = m[f]!;
      const borang = /<form id="semak-borang"[^>]*>/.exec(html)?.[0] ?? "";
      expect(borang, f).toContain('method="post"');
      expect(borang, f).not.toContain("action=");
      expect(/<input id="semak-domain"[^>]*>/.exec(html)?.[0], f).not.toMatch(/\bname=/);
      expect(html, f).toContain("<script>// The public domain check in the browser");
    }
    // The script only ever reads the address to leave it; it never writes the name into one.
    expect(SKRIP).not.toMatch(/history\.|URLSearchParams|location\.(search|hash|href\s*=)|\?domain=|encodeURIComponent/);
  });

  it("from the dashboard hands the name to the check page; on the check page checks in place", () => {
    const m = muka(SEMAK);
    expect(dataBlok(m["index.html"]!).ke).toBe("check/");
    expect(dataBlok(m["ms/index.html"]!).ke).toBe("check/");
    expect(dataBlok(m["check/index.html"]!).ke).toBeUndefined();
    const [wira = ""] = m["index.html"]!.split('id="angka"');
    expect(wira).toContain("Try it yourself: Tabir's public agent checks any domain's DNS through Terminal 3");
    expect(wira).toContain('<button type="submit" class="butang">Check domain</button>');
    expect(wira).toContain('<p class="tanpa-js"><a class="butang" href="check/">Check a domain</a></p>');
    expect(wira).toContain("12 checks from outside so far, by people and by AI agents");
  });

  it("has no form and no script while the check is switched off or not configured", () => {
    for (const semak of [undefined, { ...SEMAK, aktif: false }]) {
      const m = muka(semak);
      for (const [f, html] of Object.entries(m)) {
        expect(html, f).not.toContain('id="semak-borang"');
        expect(html, f).not.toContain("<script>// The public domain check");
      }
      expect(m["check/index.html"]).toContain("The public check is closed for now.");
      expect(m["ms/check/index.html"]).toContain("Semakan awam ditutup buat masa ini.");
      // The counts and receipts stay up.
      expect(m["check/index.html"]).toContain('<span class="resit-seq">#9041</span>');
    }
  });

  it("gives agents one settings line, only when switched on and with a public address", () => {
    const bina = (mcp_papar: boolean, url_awam?: string, aktif = true) =>
      Object.fromEntries(janaHalaman(sumber(DATA_SEMAK), {
        papan: { hari: 3, pautan_repo: "https://github.com/example/tabir", ...(url_awam ? { url_awam } : {}) }, semak: { ...SEMAK, aktif, mcp_papar },
      }).map((h) => [h.fail, h.html]));
    const m = bina(true, "https://tabir.example.test");
    for (const [f, tajuk] of [["check/index.html", "Let your own agent run the check"], ["ms/check/index.html", "Biar ejen anda sendiri membuat semakan"]] as const) {
      const html = m[f]!;
      expect(html, f).toContain(`<h2>${tajuk}</h2>`);
      const baris = /id="mcp"[\s\S]*?<pre><code>([^<]*)<\/code>/.exec(html)?.[1] ?? "";
      expect(baris, f).not.toContain("\n");
      expect(JSON.parse(baris.replaceAll("&quot;", '"')), f).toEqual({
        mcpServers: { tabir: { type: "http", url: "https://tabir.example.test/check/mcp" } },
      });
    }
    for (const tanpa of [bina(false, "https://tabir.example.test"), bina(true), bina(true, "https://tabir.example.test", false)])
      for (const f of ["check/index.html", "ms/check/index.html"]) expect(tanpa[f], f).not.toContain('id="mcp"');
    // On by default since the service behind it is deployed; the public address is what still gates a fork's page.
    expect(lalai.semak.mcp_papar).toBe(true);
  });

  it("shows page checks, MCP checks and our tests apart, and receipts as a log number and a time only", () => {
    const html = muka(SEMAK)["check/index.html"]!;
    const kiraan = html.slice(html.indexOf('id="kiraan"'));
    expect(kiraan).toMatch(/From this page<\/dt><dd class="angka">7</);
    expect(kiraan).toMatch(/From AI agents over MCP<\/dt><dd class="angka">3</);
    expect(kiraan).toContain("<p>12 checks from outside so far, by people and by AI agents.");
    expect(kiraan).not.toContain("isitors<");
    expect(kiraan).toMatch(/Our own tests<\/dt><dd class="angka">3</);
    const resit = /<ol class="resit">(.*?)<\/ol>/.exec(kiraan)?.[1] ?? "";
    expect(resit.match(/<li /g)).toHaveLength(2);
    expect(resit).toContain('<span class="resit-seq">#9041</span><time datetime="2026-11-16T16:01:00Z">2026-11-16 16:01 UTC</time>');
    expect(resit.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).toBe("#9041 2026-11-16 16:01 UTC #8990 2026-11-16 09:12 UTC");
  });

  it("says when it opened while there is no visitor to count, never a zero, and gives our tests apart", () => {
    const m = muka({ ...SEMAK, dibuka: "2026-11-15" }, sumber({ ...DATA_SEMAK, data: { ...DATA_SEMAK.data, semakan: 0, pelawat: 0, baris: [] } }));
    for (const [f, ayat] of [["check/index.html", "Open since 15 Nov. Checks are counted here from the first one. We ran 3 tests of our own"],
      ["ms/check/index.html", "Dibuka sejak 15 Nov. Semakan dikira di sini bermula dengan yang pertama. Kami menjalankan 3 ujian sendiri"]] as const) {
      const kiraan = m[f]!.slice(m[f]!.indexOf('id="kiraan"'));
      expect(kiraan).toContain(ayat);
      expect(kiraan).not.toContain('class="angka"');
    }
  });

  it("says nothing about a date without one, or while the check is closed", () => {
    const m = muka(SEMAK, sumber());
    expect(m["check/index.html"]).toContain("<p>Checks are counted here from the first one.</p>");
    expect(muka({ ...SEMAK, aktif: false, dibuka: "2026-11-15" }, sumber())["check/index.html"]).toMatch(/<p>No check has been made yet\.<\/p>/);
    expect(m["index.html"]).not.toContain("from outside so far");
  });

  it("gives the checks so far in the hero as checks, one in the singular, and never as a number of people", () => {
    const wira = (semakan: number, f = "index.html") =>
      /check\/#kiraan">([^<]*)</.exec(muka(SEMAK, sumber({ ...DATA_SEMAK, data: { ...DATA_SEMAK.data, semakan } }))[f]!)?.[1];
    expect(wira(1)).toBe("1 check from outside so far. It is in the Terminal 3 log.");
    expect(wira(3)).toBe("3 checks from outside so far, by people and by AI agents. Each one is in the Terminal 3 log.");
    expect(wira(3, "ms/index.html")).toBe("3 semakan dari luar setakat ini, oleh orang dan oleh ejen AI. Setiap satu ada dalam log Terminal 3.");
    expect(wira(0)).toBeUndefined();
  });

  it("names the days of the checks from before the doors were counted apart, and drops the line without any", () => {
    const label = (dibuka: string, sebelum: number, sebelum_hingga: string | null, f = "check/index.html") =>
      /<dt>([^<]*(?:counted apart|dikira berasingan))<\/dt><dd class="angka">(\d+)</.exec(
        muka({ ...SEMAK, dibuka }, sumber({ ...DATA_SEMAK, data: { ...DATA_SEMAK.data, sebelum, sebelum_hingga } }))[f]!)?.slice(1);
    expect(label("2026-12-22", 5, "2026-12-23")).toEqual(["22 to 23 December, before the two were counted apart", "5"]);
    expect(label("2026-12-22", 5, "2026-12-23", "ms/check/index.html")).toEqual(["22 hingga 23 Disember, sebelum kedua-duanya dikira berasingan", "5"]);
    expect(label("2026-11-30", 5, "2026-12-02")?.[0]).toBe("30 November to 2 December, before the two were counted apart");
    expect(label("2026-12-23", 5, "2026-12-23")?.[0]).toBe("23 December, before the two were counted apart");
    expect(label("2026-12-22", 0, null)).toBeUndefined();
  });

  it("takes the example name, limits and ranges from the config, never from the language files", () => {
    for (const b of ["en", "ms"] as const) expect(JSON.stringify(muatKamusPapan(b))).not.toContain(SEMAK.contoh);
    const html = muka({ ...SEMAK, contoh: "contoh.test", had: { ...SEMAK.had, sejam_pelawat: 4, jeda_ms: 20_000 } })["check/index.html"]!;
    expect(html).toContain('placeholder="contoh.test"');
    expect(html).toContain("A name such as contoh.test, without https:// or a path.");
    expect(html).toContain("Each visitor can make 4 checks an hour. Checks run one at a time, 20 seconds apart");
    const d = dataBlok(html);
    expect(d.julat).toEqual(SEMAK.cloudflare.julat);
    expect(d.teks.kosong).toBe("Type a domain name, such as contoh.test.");
    expect(d.teks.tunggu).toContain(`up to ${Math.ceil((20_000 + SEMAK.had.masa_ms) / 1000)} seconds`);
  });

  it("says the domain is not stored, in both languages, and no longer says nothing is hosted", () => {
    const m = muka(SEMAK);
    expect(dataBlok(m["check/index.html"]!).teks.simpan).toMatch(/^Tabir does not store the domain\./);
    expect(dataBlok(m["ms/check/index.html"]!).teks.simpan).toMatch(/^Tabir tidak menyimpan domain itu\./);
    for (const b of ["en", "ms"] as const) {
      const j = muatKamusPapan(b)["soalan.5.j"]!;
      expect(j).not.toMatch(/There is no hosted service|Tiada servis dihoskan/);
      expect(j).toMatch(b === "en" ? /public domain check/ : /semakan domain awam/);
    }
  });

  it("keeps the data block from closing its script element", () => {
    const html = muka({ ...SEMAK, contoh: "</script><b>x" })["check/index.html"]!;
    const blok = /<script type="application\/json" id="semak-data">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
    expect(blok).not.toContain("<");
    expect(JSON.parse(blok).teks.kosong).toContain("</script><b>x");
  });
});

describe("browser script", () => {
  const k = klien();
  const teks = (b: "en" | "ms") => dataBlok(muka(SEMAK)[b === "en" ? "check/index.html" : "ms/check/index.html"]!).teks;
  const JULAT = SEMAK.cloudflare.julat;

  it("trims what a visitor pastes to a bare name", () => {
    expect(k.bersih("  HTTPS://Www.Example.com:443/path?q=1#x ")).toBe("www.example.com");
    expect(k.bersih("user@example.org.")).toBe("example.org");
    expect(k.bersih("example.net/")).toBe("example.net");
  });

  it("tells Cloudflare's addresses from the rest, IPv4 and IPv6", () => {
    expect(k.dalamJulat("104.16.132.229", JULAT)).toBe(true);
    expect(k.dalamJulat("172.67.0.1", JULAT)).toBe(true);
    expect(k.dalamJulat("172.72.0.1", JULAT)).toBe(false);
    expect(k.dalamJulat("93.184.215.14", JULAT)).toBe(false);
    expect(k.dalamJulat("2606:4700::6810:84e5", JULAT)).toBe(true);
    expect(k.dalamJulat("2a06:98c7:1::1", JULAT)).toBe(true);
    expect(k.dalamJulat("2a06:98c8::1", JULAT)).toBe(false);
    expect(k.dalamJulat("2001:db8::1", JULAT)).toBe(false);
    expect(k.dalamJulat("not an address", JULAT)).toBe(false);
  });

  const JAWAPAN: SemakRespons = {
    wujud: true,
    alamat: { ipv4: ["104.16.132.229", "93.184.215.14"], ipv6: ["2606:4700::1"] },
    mel: { status: "ada", pelayan: ["mx1.example.net", "mx2.example.net"] },
    spf: { status: "ada", dasar: "softfail" },
    dmarc: { status: "ada", dasar: "reject", naik: 1 },
    caa: { status: "tiada" },
    dnssec: "tiada",
    pertanyaan: 9,
    gagal: [],
  };

  it("answers in plain sentences, marking what is visible, in both languages", () => {
    const en = k.tafsir(JAWAPAN, teks("en"), JULAT);
    expect(en.map((b) => [b.kunci, b.keadaan])).toEqual([
      ["alamat", "perhati"], ["mel", "baik"], ["spf", "perhati"], ["dmarc", "baik"], ["caa", "perhati"], ["dnssec", "perhati"],
    ]);
    expect(en[0]!.ayat).toBe("1 of 3 addresses are outside Cloudflare's published ranges, so anyone can see them. That alone does not make them the origin server.");
    expect(en[0]!.butir.map((b) => b.tanda)).toEqual(["Cloudflare", "visible", "Cloudflare"]);
    expect(en[1]!.ayat).toBe("Mail goes to 2 servers.");
    expect(en[3]!.ayat).toBe("Mail that fails the checks should be rejected (p=reject). Taken from a parent domain.");
    expect(en[4]!.ayat).toBe("No CAA record, so any certificate authority may issue certificates for it.");
    const ms = k.tafsir(JAWAPAN, teks("ms"), JULAT);
    expect(ms[0]!.ayat).toMatch(/^1 daripada 3 alamat berada di luar julat/);
    expect(ms[0]!.butir[1]!.tanda).toBe("kelihatan");
    expect(ms.every((b) => !b.ayat.includes("{"))).toBe(true);
  });

  it("covers every state the contract can return, never with an empty or unfilled sentence", () => {
    const s = (x: Partial<SemakRespons>) => ({ ...JAWAPAN, ...x });
    const kes: SemakRespons[] = [
      { wujud: false, pertanyaan: 1, gagal: [] },
      s({ alamat: { ipv4: [], ipv6: [] }, mel: { status: "menolak" }, spf: { status: "berganda" }, dmarc: { status: "tiada" }, caa: { status: "ada", terhad: true, pengeluar: [] }, dnssec: "ada" }),
      s({ mel: { status: "tiada" }, spf: { status: "tiada" }, dmarc: { status: "berganda", naik: 0 }, caa: { status: "ada", terhad: false, naik: 2 }, dnssec: "tidak_diketahui" }),
      s({ mel: { status: "tidak_diketahui" }, spf: { status: "ada", dasar: "pass" }, dmarc: { status: "ada", dasar: "none" }, caa: { status: "ada", terhad: true, pengeluar: ["letsencrypt.org"] } }),
      ...["fail", "neutral", "redirect"].map((d) => s({ spf: { status: "ada", dasar: d } })),
    ];
    for (const b of ["en", "ms"] as const) {
      for (const x of kes) {
        for (const r of k.tafsir(x, teks(b), JULAT)) {
          expect(r.ayat.length, `${b} ${r.kunci}`).toBeGreaterThan(10);
          expect(r.ayat, `${b} ${r.kunci}`).not.toMatch(/\{|semak\./);
        }
      }
    }
    expect(k.tafsir(kes[0], teks("en"), JULAT).map((r) => r.ayat)).toEqual(["This name does not exist in public DNS. Check the spelling."]);
    const pass = k.tafsir(kes[3], teks("en"), JULAT).find((r) => r.kunci === "spf")!;
    expect(pass.keadaan).toBe("awas");
    expect(k.tafsir(kes[3], teks("en"), JULAT).find((r) => r.kunci === "caa")!.ayat).toBe("Only this authority may issue certificates.");
  });

  it("posts JSON to the fixed path and shows the service's own sentence when it refuses", async () => {
    const dilihat: { url: string; init: { method: string; body: string } }[] = [];
    const ambil = (status: number, isi: unknown) => (url: string, init: { method: string; body: string }) => {
      dilihat.push({ url, init });
      return Promise.resolve({ ok: status === 200, status, json: () => Promise.resolve(isi) });
    };
    const ok = await k.hantar("../check/api", "example.com", "ms", teks("ms"), ambil(200, { masa: "2026-11-16T16:00:00Z", semakan: JAWAPAN }));
    expect(ok.ok).toBe(true);
    expect(dilihat[0]!.url).toBe("../check/api");
    expect(dilihat[0]!.init.method).toBe("POST");
    expect(JSON.parse(dilihat[0]!.init.body)).toEqual({ domain: "example.com", bahasa: "ms" });
    const had = await k.hantar("api", "example.com", "en", teks("en"), ambil(429, { kod: "had_jam", mesej: "You have made 10 checks in the last hour." }));
    expect(had).toEqual({ ok: false, mesej: "You have made 10 checks in the last hour.", kod: "had_jam" });
    const bukanJson = await k.hantar("api", "example.com", "en", teks("en"), () =>
      Promise.resolve({ ok: false, status: 502, json: () => Promise.reject(new Error("html")) }));
    expect(bukanJson).toEqual({ ok: false, mesej: teks("en").rangkaian, kod: "rangkaian" });
    const putus = await k.hantar("api", "example.com", "en", teks("en"), () => Promise.reject(new TypeError("offline")));
    expect(putus.mesej).toBe(teks("en").rangkaian);
  });
});
