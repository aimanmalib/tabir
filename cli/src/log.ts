// `tabir log` and `tabir guna`: the Terminal 3 activity log, raw and per agent per day.
import type { Aktiviti } from "./klien.ts";
import { cetak, pendekDid, type Konteks } from "./konteks.ts";

const JAM_MS = 3_600_000;

function peranan(e: Aktiviti): string {
  return e.custom?.ejen_peranan ?? "-";
}

export async function perintahLog(kx: Konteks, jam: number): Promise<void> {
  const entri = await kx.klien.log(kx.sekarang() - jam * JAM_MS, kx.k.log.had);
  const baris = entri.map((e) => ({
    masa: new Date(e.timestamp_ms).toISOString().replace(/\.\d+Z$/, "Z"),
    peranan: peranan(e),
    ejen: pendekDid(e.actor),
    fungsi: e.function,
    keputusan: e.outcome,
    akaun: e.custom?.akaun ?? "",
  }));
  cetak(kx, ["masa", "peranan", "ejen", "fungsi", "keputusan", "akaun"], baris, entri);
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
export function ringkasGuna(entri: Aktiviti[]): Guna[] {
  const peta = new Map<string, Guna>();
  for (const e of entri) {
    const hari = new Date(e.timestamp_ms).toISOString().slice(0, 10);
    const kunci = `${hari}\u0000${e.actor}\u0000${e.function}`;
    let g = peta.get(kunci);
    if (!g) {
      g = { hari, peranan: peranan(e), ejen: e.actor, fungsi: e.function, jumlah: 0, dinafikan: 0, ralat: 0 };
      peta.set(kunci, g);
    }
    g.jumlah++;
    if (e.outcome === "denied") g.dinafikan++;
    if (e.outcome === "error") g.ralat++;
  }
  return [...peta.values()].sort((a, b) =>
    a.hari.localeCompare(b.hari) || a.peranan.localeCompare(b.peranan) || a.fungsi.localeCompare(b.fungsi));
}

export async function perintahGuna(kx: Konteks, hari: number): Promise<void> {
  const entri = await kx.klien.log(kx.sekarang() - hari * 24 * JAM_MS, kx.k.log.had);
  const g = ringkasGuna(entri);
  cetak(kx, ["hari", "peranan", "ejen", "fungsi", "jumlah", "dinafikan", "ralat"],
    g.map((x) => ({ ...x, ejen: pendekDid(x.ejen) })), g);
}
