// The public domain check on the dashboard (ADR-0023): the fifth agent and its counts.
// Checks are counted from the Terminal 3 activity log by the label the contract
// put on each call, so a visitor's check and one of our own tests never mix.
// The log has no domain in it, and nothing here adds one.
import { existsSync, readFileSync } from "node:fs";
import type { Aktiviti } from "../../cli/src/klien.ts";
import type { Konfig } from "../../cli/src/konfig.ts";
import { bacaRekod } from "../../cli/src/rekod.ts";

/** Role of the agent behind the public check. It reads public DNS, never a Cloudflare account. */
export const EJEN_AWAM = "awam";

/** Agents that work on the Cloudflare accounts: the ones the hero counts and the pixel office seats. */
export const ejenOperasi = <T extends { peranan: string }>(ejen: T[]): T[] => ejen.filter((e) => e.peranan !== EJEN_AWAM);

/** `data.json` `semak`: what the log shows of the public check inside the window. */
export interface DataSemak {
  /** Day (UTC) of the first check in the window, a visitor's or ours. */
  mula: string;
  /** Checks visitors asked for. */
  semakan: number;
  /** Visitors, counted once per UTC day; on no day more than that day's checks. */
  pelawat: number;
  /** Our own tests, never part of `semakan`. */
  ujian: number;
  /** Receipts: the newest visitor checks, by log number and time only. */
  baris: { seq_no: number; masa: string }[];
  kos: { kredit: number | null; diukur: string };
}

export interface SumberSemak {
  data: DataSemak | null;
  /** Credits sent to the agent when it was set up; null = not recorded. */
  dana: number | null;
}

type KonfigSemakPapan = Pick<Konfig, "semak"> & { t3: Pick<Konfig["t3"], "rekod_fail"> };

/** The agent's DID as setup wrote it (public, not a secret), or null before the check is set up. */
export function bacaDidAwam(k: KonfigSemakPapan): string | null {
  if (!existsSync(k.semak.did_fail)) return null;
  const did = readFileSync(k.semak.did_fail, "utf8").trim().toLowerCase();
  return /^did:t3n:[0-9a-f]{40}$/.test(did) ? did : null;
}

/** Visitors per day from the public service. No file yet, or an unreadable one, counts nobody. */
function bacaPelawat(fail: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(readFileSync(fail, "utf8"));
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Counts from the log rows of the dashboard's window. A refused or failed call is not a check, and neither is a read
 * the same agent made for a watched domain (`bukanPelawat`, ADR-0026).
 */
export function kiraSemak(entri: Aktiviti[], did: string, k: KonfigSemakPapan, bukanPelawat: ReadonlySet<number> = new Set()): SumberSemak {
  const s = k.semak;
  const berjaya = entri.filter((e) => e.actor.toLowerCase() === did && e.function === s.fungsi && e.outcome === "success" && !bukanPelawat.has(e.seq_no));
  const luar = berjaya.filter((e) => e.custom?.sumber === "awam").sort((a, b) => b.seq_no - a.seq_no);
  const ujian = berjaya.filter((e) => e.custom?.sumber === "ujian");
  const dana = bacaRekod(k.t3.rekod_fail).semak?.dana ?? null;
  if (luar.length + ujian.length === 0) return { data: null, dana };

  const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
  const sehari = new Map<string, number>();
  for (const e of luar) {
    const h = iso(e.timestamp_ms).slice(0, 10);
    sehari.set(h, (sehari.get(h) ?? 0) + 1);
  }
  const direkod = bacaPelawat(s.pelawat_fail);
  let pelawat = 0;
  for (const [h, n] of sehari) {
    const p = direkod[h];
    if (typeof p === "number" && Number.isInteger(p) && p > 0) pelawat += Math.min(p, n);
  }
  return {
    data: {
      mula: iso(Math.min(...[...luar, ...ujian].map((e) => e.timestamp_ms))).slice(0, 10),
      semakan: luar.length, pelawat, ujian: ujian.length,
      baris: luar.slice(0, s.papar_baris).map((e) => ({ seq_no: e.seq_no, masa: iso(e.timestamp_ms) })),
      kos: { kredit: s.kos.kredit, diukur: s.kos.diukur },
    },
    dana,
  };
}
