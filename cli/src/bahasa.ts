// Every user-facing string lives in cli/bahasa/{en,ms}.json. Default English;
// TABIR_BAHASA=ms switches to Malay.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type Kamus = Record<string, string>;
export const BAHASA = ["en", "ms"] as const;
export type Bahasa = (typeof BAHASA)[number];

export function failBahasa(b: Bahasa): string {
  return fileURLToPath(new URL(`../bahasa/${b}.json`, import.meta.url));
}

export function muatKamus(b: Bahasa): Kamus {
  return JSON.parse(readFileSync(failBahasa(b), "utf8")) as Kamus;
}

export function pilihBahasa(env: NodeJS.ProcessEnv = process.env): Bahasa {
  const v = (env.TABIR_BAHASA || "").toLowerCase();
  return v === "ms" || v === "bm" ? "ms" : "en";
}

export type Terjemah = (kunci: string, nilai?: Record<string, string | number>) => string;

export function penterjemah(b: Bahasa = pilihBahasa()): Terjemah {
  const kamus = muatKamus(b);
  return dariKamus(kamus, b === "en" ? kamus : muatKamus("en"));
}

/** A translator over a loaded dictionary, falling back to `sandaran` and then the key. */
export function dariKamus(kamus: Kamus, sandaran: Kamus = kamus): Terjemah {
  return (kunci, nilai = {}) => {
    const teks = kamus[kunci] ?? sandaran[kunci] ?? kunci;
    return teks.replace(/\{(\w+)\}/g, (m, n: string) => (n in nilai ? String(nilai[n]) : m));
  };
}
