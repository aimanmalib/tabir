// Build the static dashboard: sources -> counts -> checked pages (English at the root, Malay under ms/).
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dariKamus, pilihBahasa, type Kamus, type Terjemah } from "../../cli/src/bahasa.ts";
import type { T3Klien } from "../../cli/src/klien.ts";
import { muat, type Konfig } from "../../cli/src/konfig.ts";
import { PapanBocor, semakData, semakHalaman } from "./kawal.ts";
import { bina } from "./halaman.ts";
import { binaSemak, type KonfigSemakHalaman } from "./halaman-semak.ts";
import { binaPantau, type KonfigPantauHalaman } from "./halaman-pantau.ts";
import { binaTiada } from "./halaman-tiada.ts";
import { binaJalankan } from "./jalankan.ts";
import { kumpul, namaZon, type DataPapan, type Sumber } from "./model.ts";
import { nilaiPemilikan } from "./pemilikan.ts";
import { binaSumber } from "./sumber.ts";
import { bacaPoster, POSTER_FAIL, type Poster } from "./imej.ts";
import { binaBuktiMcp, binaLlms, binaPeta, BUKTI_MCP_FAIL } from "./peta.ts";

const AKAR = fileURLToPath(new URL("..", import.meta.url));
/** The large share cards: drawn once by scripts/tangkap-kad.py into brand/, published under these names. */
const KAD_BRAND = "og-1200x630.png";
export const KAD_FAIL = "kad.png";
/** The check page's own card, in its language: a link sent to someone shows the question, not the dashboard. */
const KAD_SEMAK = {
  en: { brand: "og-check-en-1200x630.png", fail: "kad-semak-en.png" },
  ms: { brand: "og-check-ms-1200x630.png", fail: "kad-semak-ms.png" },
} as const;

export function muatKamusPapan(b: "en" | "ms"): Kamus {
  return JSON.parse(readFileSync(join(AKAR, "bahasa", `${b}.json`), "utf8")) as Kamus;
}

/** Translator for the generator's own terminal messages; TABIR_BAHASA picks the language, as in the CLI. */
export function penterjemahJana(env: NodeJS.ProcessEnv = process.env): Terjemah {
  const en = muatKamusPapan("en");
  const b = pilihBahasa(env);
  return dariKamus(b === "en" ? en : muatKamusPapan(b), en);
}

export interface HalamanSiap {
  fail: string;
  html: string;
}

/** One file of the published folder, relative to it. */
export interface FailSiap {
  fail: string;
  isi: string | Buffer;
}

type KonfigPapan = {
  papan: Pick<Konfig["papan"], "hari" | "pautan_repo"> & Partial<Pick<Konfig["papan"], "url_awam" | "mcp_registry_kunci" | "repo_dibuka" | "kos_baca" | "pemilikan" | "alat_baris">> & { video?: Partial<Konfig["papan"]["video"]> };
  operator?: Pick<Konfig["operator"], "kredit"> & Partial<Pick<Konfig["operator"], "tuntut">>;
  /** The public domain check; absent = the hero has no form and the check page says it is closed. */
  semak?: KonfigSemakHalaman;
  /** The domain watch; absent = the pages do not mention it and its own page says it is not open. */
  pantau?: KonfigPantauHalaman;
};

/** The configured public address with one trailing slash, or "" when none is set. Only https is accepted. */
export function urlAwam(k: KonfigPapan): string {
  const u = (k.papan.url_awam ?? "").trim();
  if (!u) return "";
  if (!/^https:\/\/[^/\s"<>]+(\/[^\s"<>]*)?$/.test(u)) throw new Error("papan.url_awam: an https:// address");
  return u.endsWith("/") ? u : `${u}/`;
}

/** Text without the public address, plain and as the Share link carries it: what is left is checked for zone names. */
const tanpaUrl = (teks: string, url: string) => (url ? teks.replaceAll(url, "").replaceAll(encodeURIComponent(url), "") : teks);

/** A page claims live Terminal 3 numbers unless it is the sample; without agents or an activity log it has none. */
export class TiadaDataT3 extends Error {
  constructor() {
    super("no Terminal 3 data");
    this.name = "TiadaDataT3";
  }
}

export function semakAdaData(s: Sumber): void {
  if (s.contoh !== true && (s.guna === null || s.ejen.length === 0)) throw new TiadaDataT3();
}

/** The brand mark from brand/logo.svg, inlined (no request): fixed size and namespace dropped, hidden from screen readers. */
export function tandaJenama(svg: string): string {
  const buka = svg.match(/<svg\b[^>]*>/);
  if (!buka || /<script|\bon[a-z]+=|href=/i.test(svg)) throw new Error("brand/logo.svg: not a plain inline SVG");
  const viewBox = buka[0].match(/viewBox="[^"]+"/)?.[0] ?? "";
  return svg.replace(buka[0], `<svg class="tanda" ${viewBox} aria-hidden="true" focusable="false">`).trim();
}

/** The walkthrough video link from the config, with its poster read from this host; none = no video section. */
export function pautanVideo(k: KonfigPapan): { url: string; tempoh: string; poster?: Poster } | undefined {
  const url = (k.papan.video?.url ?? "").trim();
  if (!url) return undefined;
  if (!/^https:\/\/[^/\s"<>]+(\/[^\s"<>]*)?$/.test(url)) throw new Error("papan.video.url: an https:// address");
  const poster = (k.papan.video?.poster ?? "").trim();
  return { url, tempoh: (k.papan.video?.tempoh ?? "").trim(), ...(poster ? { poster: bacaPoster(poster) } : {}) };
}

/** How the build treats the repository link: shown as is, or hidden because it is not public yet. */
export interface PilihanBina {
  /** False = the repository did not answer an anonymous request: no source link, no clone command. Default true. */
  repoAwam?: boolean;
}

/**
 * Whether the repository link answers 200 to a request with no token (a private repository answers 404).
 * Any failure counts as not public, so a page never sends visitors to a link that does not open.
 */
export async function repoTerbuka(url: string, ambil: typeof fetch = fetch, tempohMs = 10_000): Promise<boolean> {
  if (!/^https:\/\//.test(url)) return false;
  try {
    const r = await ambil(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(tempohMs) });
    await r.body?.cancel().catch(() => undefined);
    return r.status === 200;
  } catch {
    return false;
  }
}

/** Render both pages in memory. Throws PapanBocor before anything is written if a zone, host or IP would leak. */
export function janaHalaman(s: Sumber, k: KonfigPapan, p: PilihanBina = {}): HalamanSiap[] {
  return binaSemua(s, k, p).halaman;
}

/** Width and height from a PNG header (IHDR); throws on anything that is not a PNG. */
export function saizPng(isi: Buffer): { lebar: number; tinggi: number } {
  if (isi.length < 24 || isi.subarray(1, 4).toString() !== "PNG" || isi.subarray(12, 16).toString() !== "IHDR") {
    throw new Error("share card: not a PNG");
  }
  return { lebar: isi.readUInt32BE(16), tinggi: isi.readUInt32BE(20) };
}

const bacaKad = (brand: string): Buffer => readFileSync(join(AKAR, "..", "brand", brand));

function binaSemua(s: Sumber, k: KonfigPapan, p: PilihanBina = {}): { halaman: HalamanSiap[]; data: DataPapan; zon: string[]; poster?: Poster } {
  const zon = namaZon(s);
  const data = kumpul(s, k.papan.hari, k.papan.kos_baca, k.papan.pemilikan, k.papan.alat_baris);
  semakData(data, zon);
  const url = urlAwam(k);
  const css = readFileSync(join(AKAR, "src", "gaya.css"), "utf8");
  const dunia = readFileSync(join(AKAR, "src", "dunia.js"), "utf8");
  const skripSemak = readFileSync(join(AKAR, "src", "semak.js"), "utf8");
  const skripPantau = readFileSync(join(AKAR, "src", "pantau.js"), "utf8");
  const video = pautanVideo(k);
  const tanda = tandaJenama(readFileSync(join(AKAR, "..", "brand", "logo.svg"), "utf8"));
  const kadKongsi = { fail: KAD_FAIL, ...saizPng(bacaKad(KAD_BRAND)) };
  const en = muatKamusPapan("en");
  const halaman: HalamanSiap[] = [];
  const jalan: HalamanSiap[] = [];
  const semak: HalamanSiap[] = [];
  const pantau: HalamanSiap[] = [];
  const tiada: HalamanSiap[] = [];
  const akarTapak = url ? new URL(url).pathname : "/";
  for (const b of ["en", "ms"] as const) {
    const kamus = b === "en" ? en : muatKamusPapan("ms");
    semakData(kamus, zon, `bahasa/${b}`);
    const fail = b === "en" ? "index.html" : "ms/index.html";
    const asas = { bahasa: b, t: dariKamus(kamus, en), css, tanda, pautanRepo: p.repoAwam === false ? "" : k.papan.pautan_repo, urlAwam: url, dunia, kadKongsi, skripSemak, skripPantau, semak: k.semak, pantau: k.pantau };
    const html = bina(data, { ...asas, pautanLain: b === "en" ? "ms/" : "../", akar: b === "en" ? "" : "../", video });
    const run = binaJalankan(data, {
      ...asas, pautanLain: b === "en" ? "../ms/run/" : "../../run/", akar: b === "en" ? "../" : "../../", kredit: k.operator?.kredit,
      tuntut: k.operator?.tuntut, repoDibuka: k.papan.repo_dibuka, kosBaca: k.papan.kos_baca,
    });
    const kadCek = { fail: KAD_SEMAK[b].fail, ...saizPng(bacaKad(KAD_SEMAK[b].brand)), alt: "semak.og_alt" };
    const cek = binaSemak(data, { ...asas, kadKongsi: kadCek, pautanLain: b === "en" ? "../ms/check/" : "../../check/", akar: b === "en" ? "../" : "../../" });
    const jaga = binaPantau(data, { ...asas, pautanLain: b === "en" ? "../../ms/check/watch/" : "../../../check/watch/", akar: b === "en" ? "../../" : "../../../" });
    halaman.push({ fail, html });
    jalan.push({ fail: fail.replace("index.html", "run/index.html"), html: run });
    semak.push({ fail: fail.replace("index.html", "check/index.html"), html: cek });
    pantau.push({ fail: fail.replace("index.html", "check/watch/index.html"), html: jaga });
    tiada.push({ fail: fail.replace("index.html", "404.html"), html: binaTiada(data, { ...asas, akar: akarTapak, pautanLain: `${akarTapak}${b === "en" ? "ms/" : ""}` }) });
  }
  // The public address is the owner's own choice and may sit in a watched zone; everything else is checked.
  const semua = [...halaman, ...jalan, ...semak, ...pantau, ...tiada];
  for (const h of semua) semakHalaman(tanpaUrl(h.html, url), zon, h.fail);
  // Dashboards first, then the run, check and watch pages and the one for a missing address.
  return { halaman: semua, data, zon, ...(video?.poster ? { poster: video.poster } : {}) };
}

/**
 * Every file of the published folder: the dashboard, run, check, watch and 404 pages, the counts as data.json, the icon, the share images, robots.txt and,
 * with a public address, llms.txt and sitemap.xml; with a registry key, its proof file.
 * Throws before anything is returned if a zone, host or IP would leak.
 */
export function janaKeluaran(s: Sumber, k: KonfigPapan, p: PilihanBina = {}): FailSiap[] {
  const { halaman, data, zon, poster } = binaSemua(s, k, p);
  const json = JSON.stringify(data, null, 1) + "\n";
  semakHalaman(json, zon, "data.json");
  const url = urlAwam(k);
  const en = muatKamusPapan("en");
  const teksMesin = url ? [
    { fail: "llms.txt", isi: binaLlms(dariKamus(en, en), url, k.semak) },
    { fail: "sitemap.xml", isi: binaPeta(halaman, url) },
  ] : [];
  for (const f of teksMesin) semakHalaman(tanpaUrl(f.isi, url), zon, f.fail);
  const kunciMcp = (k.papan.mcp_registry_kunci ?? "").trim();
  const brand = join(AKAR, "..", "brand");
  return [
    { fail: "favicon.svg", isi: readFileSync(join(brand, "logo.svg")) },
    { fail: "og.png", isi: readFileSync(join(brand, "logo-512.png")) },
    { fail: KAD_FAIL, isi: bacaKad(KAD_BRAND) },
    ...Object.values(KAD_SEMAK).map((x) => ({ fail: x.fail, isi: bacaKad(x.brand) })),
    ...(poster ? [{ fail: POSTER_FAIL, isi: poster.isi }] : []),
    { fail: "robots.txt", isi: `User-agent: *\nAllow: /\n${url ? `\nSitemap: ${url}sitemap.xml\n` : ""}` },
    ...teksMesin,
    ...(kunciMcp ? [{ fail: BUKTI_MCP_FAIL, isi: binaBuktiMcp(kunciMcp) }] : []),
    { fail: "data.json", isi: json },
    ...halaman.map((h) => ({ fail: h.fail, isi: h.html })),
  ];
}

/**
 * Write the folder: every file goes to a scratch folder inside `keluar` first, then each is renamed into place
 * (pages last), so a reader never sees a half-written file and the folder itself keeps its identity for a bind mount.
 * A registry proof the build no longer has is removed: a key is trusted for as long as its proof is served.
 */
export function tulis(fail: FailSiap[], keluar: string): void {
  const sementara = join(keluar, `.baru-${process.pid}`);
  rmSync(sementara, { recursive: true, force: true });
  try {
    for (const f of fail) {
      const p = join(sementara, f.fail);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, f.isi);
    }
    for (const f of fail) {
      const p = join(keluar, f.fail);
      mkdirSync(dirname(p), { recursive: true });
      renameSync(join(sementara, f.fail), p);
    }
    if (!fail.some((f) => f.fail === BUKTI_MCP_FAIL)) rmSync(join(keluar, BUKTI_MCP_FAIL), { force: true });
  } finally {
    rmSync(sementara, { recursive: true, force: true });
  }
}

/**
 * `node papan/jana.js --sumber <file.json> | --t3 [--simpan-sumber <file.json>] [--keluar <folder>]`.
 * `--t3` reads Terminal 3 and the watcher's state (TABIR_OLOK=1: the offline mock), and shows the repository link
 * only when it opens without a token (`semakRepo`). A `--sumber` build (sample, demo) keeps the link. Returns an exit code.
 */
export async function jalanProses(
  argv: string[], env: NodeJS.ProcessEnv = process.env, klienUji?: (k: Konfig) => T3Klien,
  semakRepo: (url: string) => Promise<boolean> = (url) => repoTerbuka(url),
): Promise<number> {
  const ambil = (n: string) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const t = penterjemahJana(env);
  const sumber = ambil("--sumber");
  const t3 = argv.includes("--t3");
  if (!sumber === !t3) {
    process.stderr.write(`${t("jana.guna", { skrip: "jana.js" })}\n`);
    return 2;
  }
  try {
    const k = muat(env);
    const keluar = resolve(ambil("--keluar") || k.papan.keluaran || join(AKAR, "keluaran"));
    let s: Sumber;
    if (sumber) {
      s = JSON.parse(readFileSync(sumber, "utf8")) as Sumber;
    } else {
      const { klienLalai } = await import("../../cli/src/main.ts");
      s = await binaSumber(klienUji ? klienUji(k) : await klienLalai(k, env, Date.now), k);
    }
    semakAdaData(s);
    const fail = janaKeluaran(s, k, { repoAwam: t3 ? await semakRepo(k.papan.pautan_repo) : true });
    const simpan = ambil("--simpan-sumber");
    // The sources keep zone names (from the watcher's records): written only where the owner asks, never published.
    if (simpan) {
      const f = resolve(simpan);
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, JSON.stringify(s, null, 1) + "\n", { mode: 0o600 });
    }
    tulis(fail, keluar);
    // A present but unusable owner list hides the line; say why instead of dropping it silently.
    const am = nilaiPemilikan(s.zonDibaca?.map((z) => z.id), k.papan.pemilikan).amaran;
    if (am) process.stderr.write(`${t(`jana.pemilikan_${am.jenis}`, am.jenis === "bentuk" ? { medan: am.medan } : am.jenis === "luar" ? { n: am.n } : {})}\n`);
    process.stdout.write(`${fail.map((h) => join(keluar, h.fail)).join("\n")}\n`);
    if (s.semakan && (s.semakan.terpotong || s.semakan.t3 !== s.semakan.log)) {
      process.stderr.write(`${t("jana.semakan_beza", { t3: s.semakan.t3, log: s.semakan.log })}\n`);
    }
    return 0;
  } catch (e) {
    const mesej = e instanceof PapanBocor
      ? t("jana.ditolak", { jenis: t(`jana.jenis_${e.jenis}`), medan: e.medan })
      : e instanceof TiadaDataT3 ? t("jana.tiada_t3")
      : t("jana.ralat", { mesej: e instanceof Error ? e.message : String(e) });
    process.stderr.write(`${mesej}\n`);
    return 1;
  }
}
