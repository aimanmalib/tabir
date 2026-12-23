// Zones by owner (P8a): the owner's own list says which watched zone is one of their own projects and which is a
// client's business. The config holds zone ids only (never names); the page and data.json get three counts.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const KELAS = ["sendiri", "klien"] as const;
export type Kelas = (typeof KELAS)[number];

/** `papan.pemilikan`: where the owner's list came from (file and field, for the record) and zone id -> class. */
export interface KonfigPemilikan {
  sumber: string;
  zon: Record<string, Kelas>;
}

export interface Pemilikan {
  sendiri: number;
  klien: number;
  /** Watched zones the list does not name: counted, never dropped. */
  tidak_dikelas: number;
}

/** Why a present config shows no line: bad shape, ids the watcher does not read, or no complete read yet. */
export type AmaranPemilikan = { jenis: "bentuk"; medan: string } | { jenis: "luar"; n: number } | { jenis: "tiada_zon" };

const ID_ZON = /^[0-9a-f]{32}$/;

function bentuk(c: unknown): { cfg: KonfigPemilikan } | { medan: string } {
  if (!c || typeof c !== "object" || Array.isArray(c)) return { medan: "papan.pemilikan" };
  const { sumber, zon } = c as Record<string, unknown>;
  if (typeof sumber !== "string" || !sumber.trim()) return { medan: "papan.pemilikan.sumber" };
  if (!zon || typeof zon !== "object" || Array.isArray(zon) || Object.keys(zon).length === 0) return { medan: "papan.pemilikan.zon" };
  for (const [id, kelas] of Object.entries(zon)) {
    // An id that is not a Cloudflare zone id (a zone name, say) is refused, so no name sits in the config.
    if (!ID_ZON.test(id) || !(KELAS as readonly unknown[]).includes(kelas)) return { medan: "papan.pemilikan.zon" };
  }
  return { cfg: { sumber, zon: zon as Record<string, Kelas> } };
}

/**
 * Counts over the zones the watcher read, or null (no line) when the config is absent or not valid. Valid = right
 * shape and every configured id among the zones read; a zone read but not listed counts as `tidak_dikelas`.
 */
export function nilaiPemilikan(dibaca: string[] | null | undefined, c: unknown): { kiraan: Pemilikan | null; amaran: AmaranPemilikan | null } {
  if (c === undefined || c === null) return { kiraan: null, amaran: null };
  const b = bentuk(c);
  if ("medan" in b) return { kiraan: null, amaran: { jenis: "bentuk", medan: b.medan } };
  if (!dibaca || dibaca.length === 0) return { kiraan: null, amaran: { jenis: "tiada_zon" } };
  const set = new Set(dibaca);
  const luar = Object.keys(b.cfg.zon).filter((id) => !set.has(id)).length;
  if (luar > 0) return { kiraan: null, amaran: { jenis: "luar", n: luar } };
  const kiraan: Pemilikan = { sendiri: 0, klien: 0, tidak_dikelas: 0 };
  for (const id of set) kiraan[b.cfg.zon[id] ?? "tidak_dikelas"]++;
  return { kiraan, amaran: null };
}

/** One zone of the last complete DNS run: its id and how many records it holds. Never its name. */
export interface ZonDibaca {
  id: string;
  rekod: number;
}

/** Zones that hold DNS records and the records in them, or null when the baselines do not cover every zone (`zon`). */
export function kiraRekod(dibaca: ZonDibaca[] | null | undefined, zon: number | null): { zon_berekod: number; rekod: number } | null {
  if (!dibaca || dibaca.length === 0 || dibaca.length !== zon) return null;
  return { zon_berekod: dibaca.filter((z) => z.rekod > 0).length, rekod: dibaca.reduce((j, z) => j + z.rekod, 0) };
}

/**
 * Zones the watcher read in its last complete DNS run: baselines (asas/<id>.json) stamped with that run's id
 * (pengawal.json `dns_terakhir`). Null before the first complete run. The zone name is not kept.
 */
export function zonDibaca(state: string): ZonDibaca[] | null {
  const failState = join(state, "pengawal.json");
  const folder = join(state, "asas");
  if (!existsSync(failState) || !existsSync(folder)) return null;
  const akhir = (JSON.parse(readFileSync(failState, "utf8")) as { dns_terakhir?: unknown }).dns_terakhir;
  if (typeof akhir !== "string" || !akhir) return null;
  const zon: ZonDibaca[] = [];
  for (const f of readdirSync(folder).filter((x) => x.endsWith(".json")).sort()) {
    const a = JSON.parse(readFileSync(join(folder, f), "utf8")) as { zon_id?: unknown; dikemas?: unknown; rekod?: unknown };
    if (a.dikemas === akhir && typeof a.zon_id === "string" && ID_ZON.test(a.zon_id)) zon.push({ id: a.zon_id, rekod: Array.isArray(a.rekod) ? a.rekod.length : 0 });
  }
  return zon;
}
