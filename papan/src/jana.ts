// Build the static dashboard: sources -> counts -> checked pages (English at the root, Malay under ms/).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dariKamus, pilihBahasa, type Kamus, type Terjemah } from "../../cli/src/bahasa.ts";
import type { T3Klien } from "../../cli/src/klien.ts";
import { muat, type Konfig } from "../../cli/src/konfig.ts";
import { PapanBocor, semakData, semakHalaman } from "./kawal.ts";
import { bina } from "./halaman.ts";
import { kumpul, namaZon, type Sumber } from "./model.ts";
import { binaSumber } from "./sumber.ts";

const AKAR = fileURLToPath(new URL("..", import.meta.url));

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

/** The brand mark from brand/logo.svg, inlined (no request): fixed size and namespace dropped, hidden from screen readers. */
export function tandaJenama(svg: string): string {
  const buka = svg.match(/<svg\b[^>]*>/);
  if (!buka || /<script|\bon[a-z]+=|href=/i.test(svg)) throw new Error("brand/logo.svg: not a plain inline SVG");
  const viewBox = buka[0].match(/viewBox="[^"]+"/)?.[0] ?? "";
  return svg.replace(buka[0], `<svg class="tanda" ${viewBox} aria-hidden="true" focusable="false">`).trim();
}

/** Render both pages in memory. Throws PapanBocor before anything is written if a zone, host or IP would leak. */
export function janaHalaman(s: Sumber, k: Pick<Konfig, "papan">): HalamanSiap[] {
  const zon = namaZon(s);
  const data = kumpul(s, k.papan.hari);
  semakData(data, zon);
  const css = readFileSync(join(AKAR, "src", "gaya.css"), "utf8");
  const tanda = tandaJenama(readFileSync(join(AKAR, "..", "brand", "logo.svg"), "utf8"));
  const en = muatKamusPapan("en");
  const halaman: HalamanSiap[] = [];
  for (const b of ["en", "ms"] as const) {
    const kamus = b === "en" ? en : muatKamusPapan("ms");
    semakData(kamus, zon, `bahasa/${b}`);
    const fail = b === "en" ? "index.html" : "ms/index.html";
    const html = bina(data, {
      bahasa: b, t: dariKamus(kamus, en), css, tanda,
      pautanLain: b === "en" ? "ms/" : "../", pautanRepo: k.papan.pautan_repo,
    });
    semakHalaman(html, zon, fail);
    halaman.push({ fail, html });
  }
  return halaman;
}

export function tulis(halaman: HalamanSiap[], keluar: string): void {
  for (const h of halaman) {
    const f = join(keluar, h.fail);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(`${f}.tmp`, h.html);
    renameSync(`${f}.tmp`, f);
  }
}

/**
 * `node papan/jana.js --sumber <file.json> | --t3 [--simpan-sumber <file.json>] [--keluar <folder>]`.
 * `--t3` reads Terminal 3 and the watcher's state (TABIR_OLOK=1: the offline mock). Returns an exit code.
 */
export async function jalanProses(
  argv: string[], env: NodeJS.ProcessEnv = process.env, klienUji?: (k: Konfig) => T3Klien,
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
    const halaman = janaHalaman(s, k);
    const simpan = ambil("--simpan-sumber");
    // The sources keep zone names (from the watcher's records): written only where the owner asks, never published.
    if (simpan) {
      const f = resolve(simpan);
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, JSON.stringify(s, null, 1) + "\n", { mode: 0o600 });
    }
    tulis(halaman, keluar);
    process.stdout.write(`${halaman.map((h) => join(keluar, h.fail)).join("\n")}\n`);
    if (s.semakan && (s.semakan.terpotong || s.semakan.t3 !== s.semakan.log)) {
      process.stderr.write(`${t("jana.semakan_beza", { t3: s.semakan.t3, log: s.semakan.log })}\n`);
    }
    return 0;
  } catch (e) {
    const mesej = e instanceof PapanBocor
      ? t("jana.ditolak", { jenis: t(`jana.jenis_${e.jenis}`), medan: e.medan })
      : t("jana.ralat", { mesej: e instanceof Error ? e.message : String(e) });
    process.stderr.write(`${mesej}\n`);
    return 1;
  }
}
