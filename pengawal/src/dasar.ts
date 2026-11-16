// Posture policy, read from the owner's dasar.json (example in contoh/dasar.json).
// The repo holds no real zone names: the list lives only in the owner's config.
import { existsSync, readFileSync } from "node:fs";

export interface AbaiPeraturan {
  /** Record name glob; `*` matches one or more characters. */
  nama: string;
  /** Record type (A, TXT, ...); empty or missing = any type. */
  jenis?: string;
}

export interface Dasar {
  /** Names that must never be proxied ("grey"). Globs allowed: `*.example.test`. */
  mesti_kelabu: string[];
  /** Minimum TLS version per account that has one set; other accounts are report only. */
  tls_min: Record<string, string>;
  /** Records that change on purpose (verification TXT and the like). */
  abai: AbaiPeraturan[];
}

const KOSONG: Dasar = { mesti_kelabu: [], tls_min: {}, abai: [] };

export function muatDasar(fail: string): Dasar {
  if (!existsSync(fail)) return { ...KOSONG };
  const d = JSON.parse(readFileSync(fail, "utf8")) as Partial<Dasar>;
  return {
    mesti_kelabu: (d.mesti_kelabu ?? []).map((x) => x.toLowerCase()),
    tls_min: d.tls_min ?? {},
    abai: d.abai ?? [],
  };
}

/** Case-insensitive glob over a DNS name: `*` = one or more characters, nothing else is special. */
export function padanGlob(corak: string, nama: string): boolean {
  const re = corak
    .toLowerCase()
    .split("*")
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".+");
  return new RegExp(`^${re}$`).test(nama.toLowerCase());
}

export function mestiKelabu(d: Dasar, nama: string): boolean {
  return d.mesti_kelabu.some((c) => padanGlob(c, nama));
}

export function diabai(d: Dasar, nama: string, jenis: string): boolean {
  return d.abai.some((a) => padanGlob(a.nama, nama) && (!a.jenis || a.jenis.toUpperCase() === jenis.toUpperCase()));
}

/** Compare dotted TLS versions ("1.2" < "1.3"). */
export function tlsDiBawah(nilai: string, min: string): boolean {
  const n = (v: string) => v.split(".").map((x) => Number(x) || 0);
  const [a, b] = [n(nilai), n(min)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d < 0;
  }
  return false;
}
