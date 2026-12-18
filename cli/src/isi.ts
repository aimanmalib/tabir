// Self top-up for an agent that runs out of credit in the middle of a read.
// Used by the watcher for its own agent (pengawal.isi_sendiri) and by the CLI
// when it runs inside a `siasat` triage session (siasat.isi_sendiri), so a
// triage session never fails on an empty agent while the tenant has credit.
import { KreditRalat, type T3Klien } from "./klien.ts";

/** A top-up made for one agent during one run or one command (whole credits). */
export interface IsiSendiri {
  /** Credits moved to the agent so far. */
  jumlah: number;
  /** What the refused call needed, as Terminal 3 reported it. */
  perlu: number;
  /** How many top-ups so far (at most `maks`). */
  kali: number;
}

/**
 * Wrap the client so that when the agent runs out of credit mid-run
 * (Terminal 3 has no call that reads an agent's balance, so this is the first
 * sign), it is topped up from the tenant with `dana.isi` and the refused call
 * is tried again, after a short wait (an immediate retry still saw 0 on
 * testnet). This can happen up to `maks` times, so a full pass finishes even
 * when one top-up does not cover it (ADR-0014). The node's `required` figure
 * is recorded but not used as the amount: on testnet it reported 10,000 while
 * 200 credits paid for five reads (ADR-0010). A top-up only happens when the
 * tenant balance, less what was already moved, stays at or above
 * `dana.henti_baki` after it. `baki` may be a function: then the tenant
 * balance is read only when a top-up is about to happen, once. A refusal
 * right after a top-up, or past the cap, is thrown as before.
 */
export function klienIsiSendiri(
  klien: T3Klien,
  o: {
    isi: number;
    /** Tenant balance in whole credits, or a reader for it (called at most once). */
    baki: number | null | (() => Promise<number | null>);
    henti_baki: number;
    dicatat: (i: IsiSendiri) => void;
    /** Most top-ups through this client. */
    maks: number;
    /** Wait after the top-up before the retry: a transfer takes a moment to land. */
    tunggu: () => Promise<void>;
  },
): T3Klien {
  let kali = 0;
  let jumlah = 0;
  let baki: number | null | undefined = typeof o.baki === "function" ? undefined : o.baki;
  const w = Object.create(klien) as T3Klien;
  w.cfBaca = async (agen, input) => {
    try {
      return await klien.cfBaca(agen, input);
    } catch (e) {
      if (kali >= o.maks || !(e instanceof KreditRalat) || o.isi <= 0) throw e;
      if (baki === undefined) baki = await (o.baki as () => Promise<number | null>)().catch(() => null);
      if (baki === null) throw e;
      if (o.henti_baki > 0 && baki - jumlah - o.isi < o.henti_baki) throw e;
      kali++;
      jumlah += o.isi;
      await klien.isiDana(agen, o.isi);
      o.dicatat({ jumlah, perlu: e.perlu, kali });
      await o.tunggu();
      return await klien.cfBaca(agen, input);
    }
  };
  return w;
}
