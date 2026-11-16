// Shared state for one CLI run, plus output helpers (table or --json).
import type { Terjemah } from "./bahasa.ts";
import type { Konfig } from "./konfig.ts";
import { TabirRalat, type T3Klien } from "./klien.ts";

export interface Konteks {
  k: Konfig;
  t: Terjemah;
  klien: T3Klien;
  json: boolean;
  env: NodeJS.ProcessEnv;
  /** Agent from --agen, or undefined when not given on the command line. */
  agenBendera: string | undefined;
  tulis: (teks: string) => void;
  /** Reads one secret line without echo (TTY) or from a pipe. */
  bacaRahsia: (gesaan: string) => Promise<string>;
  sekarang: () => number;
}

/**
 * Agent for this call: --agen, then TABIR_AGEN, then the configured default (unless `wajib`).
 * TABIR_AGEN_KUNCI pins one agent: a session launched as `siasat` cannot borrow another agent's key.
 */
export function pilihAgen(kx: Konteks, wajib = false): string {
  const kunci = kx.env.TABIR_AGEN_KUNCI;
  const agen = kx.agenBendera || kx.env.TABIR_AGEN || kunci || (wajib ? "" : kx.k.agen.lalai);
  if (kunci && agen !== kunci) throw new TabirRalat("ralat.agen_dikunci", { agen, kunci }, 2);
  if (!agen) throw new TabirRalat("ralat.agen_wajib", {}, 2);
  if (!kx.k.agen.nama.includes(agen)) {
    throw new TabirRalat("ralat.agen_tidak_dikenali", { agen, senarai: kx.k.agen.nama.join(", ") }, 2);
  }
  return agen;
}

export type Baris = Record<string, string | number | boolean>;

/** Print rows as JSON (with --json) or as an aligned table with translated headers. */
export function cetak(kx: Konteks, lajur: string[], baris: Baris[], json: unknown = baris): void {
  if (kx.json) {
    kx.tulis(JSON.stringify(json, null, 2));
    return;
  }
  if (baris.length === 0) {
    kx.tulis(kx.t("umum.tiada_baris"));
    return;
  }
  const kepala = lajur.map((l) => kx.t(`lajur.${l}`));
  const sel = baris.map((b) => lajur.map((l) => String(b[l] ?? "")));
  const lebar = kepala.map((h, i) => Math.max(h.length, ...sel.map((s) => (s[i] ?? "").length)));
  const garis = (s: string[]) => s.map((v, i) => v.padEnd(lebar[i] ?? 0)).join("  ").trimEnd();
  kx.tulis([garis(kepala), garis(lebar.map((n) => "-".repeat(n))), ...sel.map(garis)].join("\n"));
}

/** `did:t3n:abcdef…1234`: enough to tell agents apart, short enough for a table. */
export function pendekDid(did: string): string {
  const m = /^(did:[a-z0-9]+:)(.+)$/i.exec(did);
  if (!m) return did;
  const ekor = m[2] ?? "";
  return ekor.length <= 12 ? did : `${m[1]}${ekor.slice(0, 6)}…${ekor.slice(-4)}`;
}
