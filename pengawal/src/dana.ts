// Credit guard for the watcher. Before any contract call a run checks two
// things: which configured accounts have a sealed read token (an account
// without one would only fail, so it is skipped and named once), and how much
// credit the tenant has left (the agents are funded from it). Below
// `dana.henti_baki` the run is skipped without a single `cf-baca` call; below
// `dana.amaran_baki` it runs and warns. Each warning goes out at most once a
// day per level. A threshold of 0 turns that check off.
import { bacaCincangan } from "../../cli/src/rahsia.ts";
import type { Konfig } from "../../cli/src/konfig.ts";

export interface PecahanAkaun {
  /** Accounts with a sealed read token, in config order. */
  aktif: string[];
  /** Accounts without one: skipped, no Terminal 3 call. */
  tanpa: string[];
}

/** Split the configured accounts by whether `cf_<label>` was sealed (the hash file holds the names). */
export function pecahAkaun(k: Pick<Konfig, "akaun" | "rahsia">): PecahanAkaun {
  const c = bacaCincangan(k.rahsia.cincangan_fail);
  const aktif: string[] = [];
  const tanpa: string[] = [];
  for (const a of k.akaun) (`${k.rahsia.awalan_baca}${a}` in c ? aktif : tanpa).push(a);
  return { aktif, tanpa };
}

export type TahapBaki = "henti" | "amaran" | "cukup" | "tidak_diketahui";

/** Judge the tenant balance (whole credits) against the configured thresholds. */
export function nilaiBaki(baki: number | null, dana: Pick<Konfig["dana"], "henti_baki" | "amaran_baki">): TahapBaki {
  if (baki === null || !Number.isFinite(baki)) return "tidak_diketahui";
  if (dana.henti_baki > 0 && baki < dana.henti_baki) return "henti";
  if (dana.amaran_baki > 0 && baki < dana.amaran_baki) return "amaran";
  return "cukup";
}
