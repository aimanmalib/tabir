// Credit guard for the watcher. Before any contract call a run checks two
// things: which accounts have a sealed read token (a configured account
// without one would only fail, so it is skipped and named once; with
// `pengawal.akaun_dari_meterai` an account sealed later but not yet listed
// joins on its own), and how much
// credit the tenant has left (the agents are funded from it). Below
// `dana.henti_baki` the run is skipped without a single `cf-baca` call; below
// `dana.amaran_baki` it runs and warns. Each warning goes out at most once a
// day per level. A threshold of 0 turns that check off.
import { KreditRalat, type T3Klien } from "../../cli/src/klien.ts";
import type { Konfig } from "../../cli/src/konfig.ts";
import { bacaCincangan } from "../../cli/src/rahsia.ts";

export interface PecahanAkaun {
  /** Accounts with a sealed read token: config order, then sealed-only labels sorted. */
  aktif: string[];
  /** Accounts without one: skipped, no Terminal 3 call. */
  tanpa: string[];
}

/**
 * Split the configured accounts by whether `cf_<label>` was sealed (the hash file holds the names).
 * With `pengawal.akaun_dari_meterai`, a sealed read token whose label is not in `akaun` is watched too,
 * so sealing a new account needs no config edit. Purge tokens are never read as accounts.
 */
export function pecahAkaun(k: Pick<Konfig, "akaun" | "rahsia" | "pengawal">): PecahanAkaun {
  const c = bacaCincangan(k.rahsia.cincangan_fail);
  const { awalan_baca: baca, awalan_purge: purge } = k.rahsia;
  const aktif: string[] = [];
  const tanpa: string[] = [];
  for (const a of k.akaun) (`${baca}${a}` in c ? aktif : tanpa).push(a);
  if (k.pengawal.akaun_dari_meterai) {
    const tambahan = Object.keys(c)
      .filter((n) => n.startsWith(baca) && !n.startsWith(purge))
      .map((n) => n.slice(baca.length))
      .filter((a) => a.length > 0 && !k.akaun.includes(a))
      .sort();
    aktif.push(...tambahan);
  }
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

/** A top-up the watcher made for its own agent during one run (whole credits). */
export interface IsiSendiri {
  jumlah: number;
  /** What the refused call needed, as Terminal 3 reported it. */
  perlu: number;
}

/**
 * Wrap the client so that when the watcher's agent runs out of credit mid-run
 * (Terminal 3 has no call that reads an agent's balance, so this is the first
 * sign), it is topped up from the tenant ONCE per run with `dana.isi` and the
 * refused call is tried again ONCE, after `pengawal.isi_tunggu_ms` (an
 * immediate retry still saw 0 on testnet). The node's `required` figure is recorded
 * but not used as the amount: on testnet it reported 10,000 while 200 credits
 * paid for five reads (ADR-0010). The top-up only happens when the tenant
 * balance read at the start of the run stays at or above `dana.henti_baki`
 * after it. Any second refusal ends the run as before.
 */
export function klienIsiSendiri(
  klien: T3Klien,
  o: {
    isi: number; baki: number | null; henti_baki: number; dicatat: (i: IsiSendiri) => void;
    /** Wait after the top-up before the retry: a transfer takes a moment to land (pengawal.isi_tunggu_ms). */
    tunggu: () => Promise<void>;
  },
): T3Klien {
  let sudah = false;
  const w = Object.create(klien) as T3Klien;
  w.cfBaca = async (agen, input) => {
    try {
      return await klien.cfBaca(agen, input);
    } catch (e) {
      if (sudah || !(e instanceof KreditRalat) || o.isi <= 0 || o.baki === null) throw e;
      const jumlah = o.isi;
      if (o.henti_baki > 0 && o.baki - jumlah < o.henti_baki) throw e;
      sudah = true;
      await klien.isiDana(agen, jumlah);
      o.dicatat({ jumlah, perlu: e.perlu });
      await o.tunggu();
      return await klien.cfBaca(agen, input);
    }
  };
  return w;
}
