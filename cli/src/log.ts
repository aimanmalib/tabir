// `tabir log` and `tabir guna`: the Terminal 3 activity log, raw and per agent per day.
import type { Aktiviti, HasilLog } from "./klien.ts";
import { cetak, pendekDid, type Konteks } from "./konteks.ts";
import { senaraiEjen } from "./sedia.ts";

const JAM_MS = 3_600_000;

/** Role of each configured agent, by DID. */
export type PerananDid = ReadonlyMap<string, string>;

/**
 * A configured agent's role by its DID first: a call that failed before the
 * contract labelled it, or one made before the label existed, still belongs
 * to that agent. The row's own label is the fallback for any other caller.
 */
function peranan(e: Aktiviti, ikutDid: PerananDid): string {
  return ikutDid.get(e.actor) ?? e.custom?.ejen_peranan ?? "-";
}

function perananKonfig(kx: Konteks): PerananDid {
  return new Map(senaraiEjen(kx.k).map((e) => [e.did, e.peranan]));
}

/** Every row since `dariMs`, all pages up to the configured page cap; `terpotong` = the cap ended the walk. */
function bacaLog(kx: Konteks, dariMs: number): Promise<HasilLog> {
  return kx.klien.log(dariMs, Infinity, { halamanMaks: kx.k.log.had_halaman });
}

/** Prints the log rows; returns true when the page cap cut the window short. */
export async function perintahLog(kx: Konteks, jam: number): Promise<boolean> {
  const { entri, terpotong } = await bacaLog(kx, kx.sekarang() - jam * JAM_MS);
  const ikutDid = perananKonfig(kx);
  const baris = entri.map((e) => ({
    masa: new Date(e.timestamp_ms).toISOString().replace(/\.\d+Z$/, "Z"),
    peranan: peranan(e, ikutDid),
    ejen: pendekDid(e.actor),
    fungsi: e.function,
    keputusan: e.outcome,
    akaun: e.custom?.akaun ?? "",
  }));
  cetak(kx, ["masa", "peranan", "ejen", "fungsi", "keputusan", "akaun"], baris, entri);
  return terpotong;
}

export interface Guna {
  hari: string;
  peranan: string;
  ejen: string;
  fungsi: string;
  jumlah: number;
  dinafikan: number;
  ralat: number;
}

/** Calls per (UTC day, agent, function), with denied and failed counts. */
export function ringkasGuna(entri: Aktiviti[], ikutDid: PerananDid = new Map()): Guna[] {
  const peta = new Map<string, Guna>();
  for (const e of entri) {
    const hari = new Date(e.timestamp_ms).toISOString().slice(0, 10);
    const kunci = `${hari}\u0000${e.actor}\u0000${e.function}`;
    let g = peta.get(kunci);
    if (!g) {
      g = { hari, peranan: peranan(e, ikutDid), ejen: e.actor, fungsi: e.function, jumlah: 0, dinafikan: 0, ralat: 0 };
      peta.set(kunci, g);
    }
    g.jumlah++;
    if (e.outcome === "denied") g.dinafikan++;
    if (e.outcome === "error") g.ralat++;
  }
  return [...peta.values()].sort((a, b) =>
    a.hari.localeCompare(b.hari) || a.peranan.localeCompare(b.peranan) || a.fungsi.localeCompare(b.fungsi));
}

/** Prints calls per day; returns true when the page cap cut the window short. */
export async function perintahGuna(kx: Konteks, hari: number): Promise<boolean> {
  const { entri, terpotong } = await bacaLog(kx, kx.sekarang() - hari * 24 * JAM_MS);
  const g = ringkasGuna(entri, perananKonfig(kx));
  cetak(kx, ["hari", "peranan", "ejen", "fungsi", "jumlah", "dinafikan", "ralat"],
    g.map((x) => ({ ...x, ejen: pendekDid(x.ejen) })), g);
  return terpotong;
}
