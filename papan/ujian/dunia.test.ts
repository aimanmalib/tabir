// The hero's pixel world, the video slot, "Try tabir" and the questions: counts only reach the canvas, the script is
// inlined, the video section appears only when a walkthrough link is configured, and both languages carry every part.
import { describe, expect, it } from "vitest";
import { dariKamus } from "../../cli/src/bahasa.ts";
import { bina } from "../src/halaman.ts";
import { janaHalaman, muatKamusPapan, pautanVideo } from "../src/jana.ts";
import { kumpul, type Sumber } from "../src/model.ts";
import { sprit } from "../src/rajah.ts";

const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const ZON = "kedai.example.test";

function sumber(): Sumber {
  return {
    dijana: "2026-11-16T16:20:00Z",
    ejen: [{ peranan: "pengawal", did: did("a") }, { peranan: "siasat", did: did("b") }],
    guna: [{ hari: "2026-11-16", peranan: "pengawal", ejen: did("a"), fungsi: "cf-baca", jumlah: 12, dinafikan: 1, ralat: 0 }],
    larian: [{ masa: "2026-11-16T15:00:00Z", status: "ok", zon: 5 }],
    sejarah: [{ masa: "2026-11-16T15:00:00Z", larian: "r", zon_id: "f".repeat(32), zon: ZON, selepas: { id: "1" } }],
    periksa: { masa: "2026-11-16T15:00:00Z", padanan: 0 },
    akaun: 2,
    kekerapan: { dns_minit: 60, tetapan_jam: 6 },
    identiti: { org: did("c"), penyewa: did("d") },
    kredit: { baki: 100, masa: "2026-11-16T15:00:00Z" },
    terakhir: { seq_no: 7, masa: "2026-11-16T15:59:00Z" },
  };
}
const konfig = (video?: { url: string; tempoh: string }) => ({
  papan: { hari: 3, pautan_repo: "https://github.com/example/tabir", video },
});
const muka = (video?: { url: string; tempoh: string }) =>
  Object.fromEntries(janaHalaman(sumber(), konfig(video)).map((h) => [h.fail, h.html]));

function dataDunia(html: string): unknown {
  const m = /data-dunia="([^"]*)"/.exec(html);
  expect(m).not.toBeNull();
  return JSON.parse(m![1]!.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
}

describe("three-step diagram", () => {
  it("sits in the dashboard hero in both languages, in reading order, with a sentence for every step", () => {
    for (const [f, b] of [["index.html", "en"], ["ms/index.html", "ms"]] as const) {
      const html = muka()[f]!;
      const k = muatKamusPapan(b);
      const wira = html.slice(html.indexOf('<section class="wira'), html.indexOf("</section>"));
      const rajah = /<figure class="rajah" data-rajah="aliran">([\s\S]*?)<\/figure>/.exec(wira)?.[1] ?? "";
      expect(rajah.match(/<li>/g), f).toHaveLength(3);
      expect(rajah.match(/<svg [^>]*aria-hidden="true"/g), f).toHaveLength(3);
      expect([...rajah.matchAll(/<b>([^<]*)<\/b><p>([^<]*)<\/p>/g)].map((m) => [m[1], m[2]]), f).toEqual(
        ["ejen", "kontrak", "cloudflare"].map((x) => [k[`rajah.${x}`], k[`rajah.${x}_ayat`]]));
      expect(html.split("data-rajah=").length - 1, f).toBe(1);
    }
    expect(muka()["check/index.html"]).not.toContain("data-rajah=");
  });

  it("draws every pixel of a sprite once, with colours left to the stylesheet", () => {
    const s = sprit(["aab", ".b."]);
    expect(s).toContain('<path class="p-a" d="M0 0h2v1h-2z"/>');
    expect(s).toContain('<path class="p-b" d="M2 0h1v1h-1zM1 1h1v1h-1z"/>');
    expect(s).not.toMatch(/fill=|#[0-9a-f]{3}/i);
  });
});

describe("pixel world hero", () => {
  it("is a canvas with a text label, fed counts per role and nothing else", () => {
    const html = muka()["index.html"]!;
    expect(html).toMatch(/<canvas id="dunia"[^>]* role="img" aria-label="[^"]+"/);
    expect(dataDunia(html)).toEqual({ ejen: [{ p: "pengawal", n: 12 }, { p: "siasat", n: 0 }], zon: 5, nafi: 1 });
    expect(html).not.toContain(ZON);
  });

  it("inlines the world script once in each language", () => {
    for (const html of Object.values(muka())) {
      expect(html.split('getElementById("dunia")').length - 1).toBe(1);
      expect(html).toContain("<figure class=\"dunia wira-");
    }
  });

  it("gives every agent zero steps when there is no usage data, so no one walks", () => {
    // Agent totals stay non-zero here, so only the page's own "no usage data" rule can make the steps zero.
    const d = kumpul(sumber(), 3);
    expect(d.ejen.some((e) => e.jumlah > 0)).toBe(true);
    d.guna = null;
    const en = muatKamusPapan("en");
    const html = bina(d, { bahasa: "en", t: dariKamus(en, en), css: "", tanda: "", pautanLain: "ms/", pautanRepo: "" });
    expect((dataDunia(html) as { ejen: { n: number }[] }).ejen.map((e) => e.n)).toEqual([0, 0]);
  });
});

describe("video, try and questions", () => {
  it("has no video section without a configured link", () => {
    for (const html of Object.values(muka())) expect(html).not.toContain('class="bahagian video"');
    for (const html of Object.values(muka({ url: "", tempoh: "75 s" }))) expect(html).not.toContain('class="bahagian video"');
  });

  it("links the walkthrough with its length when one is configured", () => {
    const p = muka({ url: "https://video.example.test/w", tempoh: "75 s" });
    expect(p["index.html"]).toContain('<a class="butang" href="https://video.example.test/w">Watch the walkthrough (75 s)</a>');
    expect(p["ms/index.html"]).toContain("Tonton video (75 s)");
  });

  it("refuses a video link that is not https", () => {
    expect(() => pautanVideo(konfig({ url: "http://video.example.test/w", tempoh: "" }))).toThrow(/https/);
    expect(pautanVideo(konfig())).toBeUndefined();
  });

  it("never says sample data on a live page, so the only such words are the sample banner", () => {
    for (const html of Object.values(muka())) expect(html).not.toMatch(/sample data|data contoh/i);
  });

  it("shows the offline demo command and five questions in both languages", () => {
    const p = muka();
    for (const html of [p["index.html"], p["ms/index.html"]].map(String)) {
      expect(html).toContain("bash demo/run.sh");
      expect(html.match(/<details><summary>/g)?.length).toBe(5);
      expect(html).toContain('<a href="');
      expect(html).not.toContain("\u0000");
      expect(html).not.toContain("\u0001");
    }
    expect(p["index.html"]).toContain('<a href="data.json">data.json</a>');
    expect(p["ms/index.html"]).toContain('<a href="../data.json">data.json</a>');
  });
});

describe("stylesheet", () => {
  it("has balanced braces, so no rule after an edit is silently swallowed", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("../src/gaya.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    let aras = 0;
    for (const c of css) {
      if (c === "{") aras++;
      if (c === "}") aras--;
      expect(aras).toBeGreaterThanOrEqual(0);
    }
    expect(aras).toBe(0);
  });
});
