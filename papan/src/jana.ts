// Build the static dashboard: sources -> counts -> checked pages (English at the root, Malay under ms/).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dariKamus, pilihBahasa, type Kamus, type Terjemah } from "../../cli/src/bahasa.ts";
import { muat, type Konfig } from "../../cli/src/konfig.ts";
import { PapanBocor, semakData, semakHalaman } from "./kawal.ts";
import { bina } from "./halaman.ts";
import { kumpul, namaZon, type Sumber } from "./model.ts";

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

/** Render both pages in memory. Throws PapanBocor before anything is written if a zone, host or IP would leak. */
export function janaHalaman(s: Sumber, k: Pick<Konfig, "papan">): HalamanSiap[] {
  const zon = namaZon(s);
  const data = kumpul(s, k.papan.hari);
  semakData(data, zon);
  const css = readFileSync(join(AKAR, "src", "gaya.css"), "utf8");
  const en = muatKamusPapan("en");
  const halaman: HalamanSiap[] = [];
  for (const b of ["en", "ms"] as const) {
    const kamus = b === "en" ? en : muatKamusPapan("ms");
    semakData(kamus, zon, `bahasa/${b}`);
    const fail = b === "en" ? "index.html" : "ms/index.html";
    const html = bina(data, {
      bahasa: b, t: dariKamus(kamus, en), css,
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

/** `node papan/jana.js --sumber <file.json> [--keluar <folder>]`. Returns an exit code. */
export function jalanProses(argv: string[], env: NodeJS.ProcessEnv = process.env): number {
  const ambil = (n: string) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const t = penterjemahJana(env);
  const sumber = ambil("--sumber");
  if (!sumber) {
    process.stderr.write(`${t("jana.guna", { skrip: "jana.js" })}\n`);
    return 2;
  }
  const k = muat(env);
  const keluar = resolve(ambil("--keluar") || k.papan.keluaran || join(AKAR, "keluaran"));
  try {
    const halaman = janaHalaman(JSON.parse(readFileSync(sumber, "utf8")) as Sumber, k);
    tulis(halaman, keluar);
    process.stdout.write(`${halaman.map((h) => join(keluar, h.fail)).join("\n")}\n`);
    return 0;
  } catch (e) {
    const mesej = e instanceof PapanBocor
      ? t("jana.ditolak", { jenis: t(`jana.jenis_${e.jenis}`), medan: e.medan })
      : t("jana.ralat", { mesej: e instanceof Error ? e.message : String(e) });
    process.stderr.write(`${mesej}\n`);
    return 1;
  }
}
