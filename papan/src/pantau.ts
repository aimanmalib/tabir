// The domain watch on the dashboard (ADR-0026): counts only. Agents made for watches are not listed one by one and
// not mixed into the five agents' calls, but their rows stay in the total checked against Terminal 3's own count.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Aktiviti } from "../../cli/src/klien.ts";
import type { Konfig } from "../../cli/src/konfig.ts";
import { bacaDidPantau, StorPantau, type PanggilanAwam } from "../../cli/src/pantau-stor.ts";
import { didAgen } from "../../cli/src/sedia.ts";

/** `data.json` `pantau`. The first five are other people's; `ujian` is how many requests were our own tests. */
export interface DataPantau {
  /** Requests taken up so far, ended ones included. */
  permintaan: number;
  aktif: number;
  /** Requests that got an agent, and so a DID, of their own. */
  did_sendiri: number;
  /** Reads made for them inside the window, from the Terminal 3 log. */
  panggilan: number;
  /** `panggilan` × the measured cost of one check. */
  kredit: number;
  ujian: number;
}

export interface SumberPantau {
  data: DataPantau | null;
  /** Agents made for watches, ours included (lower case). */
  did: Set<string>;
  /** Log rows the public check's agent made for a watch: not a visitor's check. */
  bukanPelawat: Set<number>;
}

/** Clocks of the nodes that stamp the log may differ a little from ours. */
const BEZA_JAM_MS = 5_000;

function bacaPanggilanAwam(state: string): PanggilanAwam[] {
  const f = join(state, "awam.jsonl");
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8").split("\n").filter((x) => x.trim()).map((x) => JSON.parse(x) as PanggilanAwam);
}

/**
 * One log row for each recorded call: the one nearest its end, inside the call's own time. A visitor's check at the
 * same moment is left alone, because a call never takes more than one row.
 */
function padan(rekod: PanggilanAwam[], entri: Aktiviti[], didAwam: string | null, fungsi: string): { seq: number; sumber: string }[] {
  const calon = entri.filter((e) => didAwam !== null && e.actor.toLowerCase() === didAwam && e.function === fungsi && e.outcome === "success");
  const diambil = new Set<number>();
  return rekod.flatMap((r) => {
    const jarak = (e: Aktiviti) => Math.abs(e.timestamp_ms - r.tamat);
    const satu = calon
      .filter((e) => !diambil.has(e.seq_no) && e.custom?.sumber === r.sumber && e.timestamp_ms >= r.mula - BEZA_JAM_MS && e.timestamp_ms <= r.tamat + BEZA_JAM_MS)
      .sort((a, b) => jarak(a) - jarak(b))[0];
    if (!satu) return [];
    diambil.add(satu.seq_no);
    return [{ seq: satu.seq_no, sumber: r.sumber }];
  });
}

export function kiraPantau(entri: Aktiviti[], k: Pick<Konfig, "pantau" | "semak">, didAwam: string | null): SumberPantau {
  const p = k.pantau;
  const ejen = bacaDidPantau(p.state);
  // Key files as well: an agent made a moment ago, or prepared for a test, may not be in the register yet.
  const kunci = existsSync(p.kunci_folder)
    ? readdirSync(p.kunci_folder).filter((n) => n.endsWith(".json") && !n.startsWith(".")).flatMap((n) => didAgen(join(p.kunci_folder, n)) ?? [])
    : [];
  const did = new Set([...ejen.map((e) => e.did), ...kunci].map((d) => d.toLowerCase()));
  const wakil = padan(bacaPanggilanAwam(p.state), entri, didAwam, k.semak.fungsi);
  const bukanPelawat = new Set(wakil.map((w) => w.seq));

  const { aktif, tamat } = new StorPantau(p).daftar();
  const semua = [...aktif, ...tamat];
  if (semua.length === 0) return { data: null, did, bukanPelawat };
  const luar = semua.filter((e) => e.sumber === "awam");
  const didLuar = new Set(luar.flatMap((e) => (e.did ? [e.did.toLowerCase()] : [])));
  const panggilan = entri.filter((e) => didLuar.has(e.actor.toLowerCase()) && e.function === k.semak.fungsi && e.outcome === "success").length
    + wakil.filter((w) => w.sumber === "awam").length;
  return {
    data: {
      permintaan: luar.length, aktif: aktif.filter((e) => e.sumber === "awam").length, did_sendiri: didLuar.size,
      panggilan, kredit: panggilan * (k.semak.kos.kredit ?? 0), ujian: semua.length - luar.length,
    },
    did, bukanPelawat,
  };
}
