// Credit guard for the watcher. Before any contract call a run checks two
// things: which accounts have a sealed read token (a configured account
// without one would only fail, so it is skipped and named once; with
// `pengawal.akaun_dari_meterai` an account sealed later but not yet listed
// joins on its own), and how much
// credit the tenant has left (the agents are funded from it). Below
// `dana.henti_baki` the run is skipped without a single `cf-baca` call; below
// `dana.amaran_baki` it runs and warns. Each warning goes out at most once a
// day per level. A threshold of 0 turns that check off.
import type { Konfig } from "../../cli/src/konfig.ts";

export { pecahAkaun, type PecahanAkaun } from "../../cli/src/rahsia.ts";

export type TahapBaki = "henti" | "amaran" | "cukup" | "tidak_diketahui";

/** Judge the tenant balance (whole credits) against the configured thresholds. */
export function nilaiBaki(baki: number | null, dana: Pick<Konfig["dana"], "henti_baki" | "amaran_baki">): TahapBaki {
  if (baki === null || !Number.isFinite(baki)) return "tidak_diketahui";
  if (dana.henti_baki > 0 && baki < dana.henti_baki) return "henti";
  if (dana.amaran_baki > 0 && baki < dana.amaran_baki) return "amaran";
  return "cukup";
}

export { klienIsiSendiri, type IsiSendiri } from "../../cli/src/isi.ts";
