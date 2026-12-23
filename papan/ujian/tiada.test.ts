// The page for an address that does not exist, and the hero's order on the dashboard.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { muat } from "../../cli/src/konfig.ts";
import { janaKeluaran } from "../src/jana.ts";
import type { Sumber } from "../src/model.ts";

const AKAR = resolve(import.meta.dirname, "../..");
const contoh = JSON.parse(readFileSync(join(AKAR, "contoh", "papan-sumber.json"), "utf8")) as Sumber;
const siap = (url_awam: string) => {
  const k = muat({ HOME: "/nonexistent", TABIR_KONFIG_DIR: "/nonexistent" });
  k.papan.url_awam = url_awam;
  k.semak.aktif = true;
  return Object.fromEntries(janaKeluaran(contoh, k).map((f) => [f.fail, String(f.isi)]));
};
const utama = (html: string) => /<main id="utama">(.*?)<\/main>/s.exec(html)![1]!;

describe("404 page", () => {
  const m = siap("https://papan.example.test/");

  it("says it in one sentence with two ways on, in each language", () => {
    const teks = (html: string) => /<p id="ke-mana"[^>]*>(.*?)<\/p>/s.exec(html)![1]!.replace(/<[^>]+>/g, "");
    expect(utama(m["404.html"]!)).toContain("<h1>There is no page here.</h1>");
    expect(teks(m["404.html"]!)).toBe("Check a domain instead, or go back to the dashboard.");
    expect(utama(m["ms/404.html"]!)).toContain("<h1>Tiada halaman di sini.</h1>");
    expect(teks(m["ms/404.html"]!)).toBe("Semak satu domain, atau kembali ke papan pemuka.");
  });

  it("links from the site's root only, because it is served at any depth", () => {
    for (const [asas, muka] of [["/", m], ["/sub/", siap("https://papan.example.test/sub/")]] as const) {
      for (const [f, rumah] of [["404.html", asas], ["ms/404.html", `${asas}ms/`]] as const) {
        const href = [...muka[f]!.matchAll(/(?:href|src)="([^"]+)"/g)].map((x) => x[1]!);
        for (const h of href) expect(h, `${f}: ${h}`).toMatch(/^(#|\/)/);
        for (const h of [rumah, `${rumah}check/`, `${rumah}run/`]) expect(href, f).toContain(h);
      }
    }
  });

  it("sets its lines a finger apart, so a wrapped link never lies over the other one", () => {
    const css = readFileSync(join(AKAR, "papan", "src", "gaya.css"), "utf8");
    const baris = /\.wira-tiada \.wira-sub \{ line-height: ([\d.]+)rem; \}/.exec(css);
    const lapik = /\.wira-tiada \.wira-sub a \{ padding-block: ([\d.]+)rem; \}/.exec(css);
    const huruf = /\.wira-sub \{ font-size: ([\d.]+)rem;/.exec(css);
    expect(Number(baris?.[1])).toBeGreaterThanOrEqual(2.75);
    // A box may reach into the space between two lines, never as far as the words of the next one.
    expect(Number(lapik?.[1])).toBeLessThan(Number(baris?.[1]) - Number(huruf?.[1]) * 1.3);
  });

  it("stays out of search results and the sitemap", () => {
    for (const f of ["404.html", "ms/404.html"]) expect(m[f]).toContain('<meta name="robots" content="noindex">');
    expect(m["sitemap.xml"]).not.toContain("404");
  });

  it("is what nginx answers with: status kept, Malay under /ms/, not reachable as a page of its own", () => {
    const conf = readFileSync(join(AKAR, "deploy", "nginx", "papan.conf"), "utf8");
    expect(conf).toMatch(/^\s*error_page 404 \$muka_tiada;/m); // no "=200": the status stays 404
    expect(conf).toMatch(/default\s+\/404\.html;/);
    expect(conf).toMatch(/~\^\/ms\(\/\|\$\)\s+\/ms\/404\.html;/);
    expect(conf).toMatch(/location ~ \^\/\(ms\/\)\?404\\\.html\$ \{\s*internal;/);
  });
});

describe("dashboard hero", () => {
  it("puts the domain form before the sentences about the agents and the last scan, so a phone shows its button at once", () => {
    const m = siap("");
    for (const f of ["index.html", "ms/index.html"]) {
      const h = utama(m[f]!);
      const letak = ['id="semak-borang"', 'class="wira-ejen"', 'class="wira-semak"'].map((x) => h.indexOf(x));
      expect(Math.min(...letak), f).toBeGreaterThan(0);
      expect(letak, f).toEqual([...letak].sort((a, b) => a - b));
    }
  });
});
