// Build the dashboard's sources (Sumber) from Terminal 3 and the watcher's state.
// Calls per agent per day come from the activity log; Terminal 3's own count
// for the same complete days is read next to it, so the page can show that
// the two agree (or that they do not) instead of asking to be trusted.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { T3Klien } from "../../cli/src/klien.ts";
import type { Konfig } from "../../cli/src/konfig.ts";
import { ringkasGuna } from "../../cli/src/log.ts";
import { bacaOperator, failOperator } from "../../cli/src/operator.ts";
import { bacaCincangan, periksa } from "../../cli/src/rahsia.ts";
import { bacaRekod } from "../../cli/src/rekod.ts";
import { senaraiEjen } from "../../cli/src/sedia.ts";
import { bacaAlat } from "./alat.ts";
import { bacaDidAwam, EJEN_AWAM, kiraSemak } from "./semak.ts";
import { kiraPantau } from "./pantau.ts";
import { senaraiHari, type StatusLarian, type Sumber } from "./model.ts";
import { zonDibaca } from "./pemilikan.ts";

const HARI_MS = 86_400_000;

type KonfigSumber = Pick<Konfig, "agen" | "state" | "rahsia" | "periksa" | "jadual" | "papan" | "semak" | "pantau"> & { pengawal: Pick<Konfig["pengawal"], "agen"> } & { t3: Pick<Konfig["t3"], "rekod_fail"> };

/** Lines of a JSONL state file, or null when the file does not exist yet. */
function bacaJsonl(fail: string): Record<string, unknown>[] | null {
  if (!existsSync(fail)) return null;
  return readFileSync(fail, "utf8").split("\n").filter((x) => x.trim())
    .map((x) => JSON.parse(x) as Record<string, unknown>);
}

export { senaraiEjen };

/** Cloudflare accounts with a sealed read token (purge tokens are not accounts of their own). */
export function akaunDimeterai(k: Pick<Konfig, "rahsia">): number {
  const { awalan_baca, awalan_purge } = k.rahsia;
  return Object.keys(bacaCincangan(k.rahsia.cincangan_fail))
    .filter((n) => n.startsWith(awalan_baca) && !n.startsWith(awalan_purge)).length;
}

const angka = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** Run lines as the dashboard needs them: no zone names, only status, counts, the tenant balance and the top-up. */
export function larian(baris: Record<string, unknown>[] | null): Sumber["larian"] {
  return baris && baris.map((l) => {
    const isi = l.isi as { jumlah?: unknown; kali?: unknown; perlu?: unknown } | undefined;
    return {
      masa: String(l.tamat), status: l.status as StatusLarian, zon: Number(l.zon) || 0,
      // Only the short skip reasons; a failure's message may quote an error, so it stays out.
      ...(l.status === "dilangkau" && typeof l.sebab === "string" ? { sebab: l.sebab } : {}),
      ...(angka(l.baki) ? { baki: l.baki } : {}),
      ...(isi && angka(isi.jumlah) ? { isi: { jumlah: isi.jumlah, kali: angka(isi.kali) ? isi.kali : 1, ...(angka(isi.perlu) ? { perlu: isi.perlu } : {}) } } : {}),
    };
  });
}

/** Tenant balance at the end of the newest run that read it (larian.jsonl `baki`), or null. */
export function kreditTerakhir(baris: Record<string, unknown>[] | null): Sumber["kredit"] {
  let akhir: { baki: number; masa: string } | null = null;
  for (const l of baris ?? []) {
    if (typeof l.baki !== "number" || !Number.isFinite(l.baki) || typeof l.tamat !== "string") continue;
    if (!akhir || l.tamat > akhir.masa) akhir = { baki: l.baki, masa: l.tamat };
  }
  return akhir;
}

export async function binaSumber(klien: T3Klien, k: KonfigSumber, sekarang: number = Date.now()): Promise<Sumber> {
  const dijana = new Date(sekarang).toISOString().replace(/\.\d+Z$/, "Z");
  const hari = senaraiHari(dijana, k.papan.hari);
  const dari = Date.parse(`${hari[0]}T00:00:00Z`);
  const hariIni = Date.parse(`${dijana.slice(0, 10)}T00:00:00Z`);
  const didAwam = bacaDidAwam(k);
  const ejen = [...senaraiEjen(k), ...(didAwam ? [{ peranan: EJEN_AWAM, did: didAwam }] : [])];

  const { entri, terpotong } = await klien.log(dari, k.papan.had_log, { ejenSahaja: true });
  // Agents made for watched domains are counted on their own; the check against Terminal 3 below keeps every row.
  const pantau = kiraPantau(entri, k, didAwam);
  const guna = ringkasGuna(entri.filter((e) => !pantau.did.has(e.actor.toLowerCase())), new Map(ejen.map((e) => [e.did, e.peranan])));

  // Whole UTC days only: Terminal 3 counts by day, and today is not over.
  let semakan: Sumber["semakan"] = null;
  if (hariIni > dari) {
    semakan = {
      dari: hari[0] ?? "",
      hingga: new Date(hariIni - HARI_MS).toISOString().slice(0, 10),
      t3: await klien.kiraAktiviti(dari, hariIni),
      log: entri.filter((e) => e.timestamp_ms < hariIni).length,
      pantau: entri.filter((e) => e.timestamp_ms < hariIni && pantau.did.has(e.actor.toLowerCase())).length,
      terpotong,
    };
  }

  const baru = entri.reduce<(typeof entri)[number] | undefined>((a, e) => (!a || e.seq_no > a.seq_no ? e : a), undefined);
  const rekod = bacaRekod(k.t3.rekod_fail);
  const barisLarian = bacaJsonl(join(k.state, "larian.jsonl"));

  const operator = bacaOperator(failOperator(k)).map((o) => o.did);
  const luar = new Set(operator);
  const imbas = periksa(k);
  return {
    dijana,
    ejen,
    guna,
    semakan,
    larian: larian(barisLarian),
    pengawal: k.pengawal.agen,
    sejarah: bacaJsonl(join(k.state, "sejarah.jsonl")),
    periksa: { masa: dijana, padanan: imbas.padanan.length },
    akaun: akaunDimeterai(k),
    kekerapan: { dns_minit: k.jadual.dns_minit, tetapan_jam: k.jadual.tetapan_jam },
    identiti: { org: rekod.org_did, penyewa: rekod.penyewa_did },
    kredit: kreditTerakhir(barisLarian),
    terakhir: baru ? { seq_no: baru.seq_no, masa: new Date(baru.timestamp_ms).toISOString().replace(/\.\d+Z$/, "Z") } : null,
    operator: { did: operator, panggilan: entri.filter((e) => luar.has(e.actor.toLowerCase())).length },
    zonDibaca: zonDibaca(k.state),
    ...(didAwam ? { semak: kiraSemak(entri, didAwam, k, pantau.bukanPelawat) } : {}),
    ...(pantau.data ? { pantau: pantau.data } : {}),
    alat: bacaAlat(k.state, barisLarian, entri, ejen.find((e) => e.peranan === k.pengawal.agen)?.did),
  };
}
