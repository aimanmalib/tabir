// State files under the state folder (never in the repo):
//   asas/<zone id>.json   baseline per zone
//   sejarah.jsonl         one line per detected change
//   larian.jsonl          one line per run
//   pengawal.json         schedule marks and alert bookkeeping
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Beza, Rekod } from "./beza.ts";

export interface Asas {
  zon_id: string;
  zon: string;
  akaun: string;
  dikemas: string;
  rekod: Rekod[];
}

export interface Perubahan extends Beza {
  masa: string;
  larian: string;
  akaun: string;
  zon_id: string;
  zon: string;
  mesti_kelabu: boolean;
}

/** A triage outcome, appended to sejarah.jsonl after the change it judges. */
export interface BarisKeputusan {
  baris: "keputusan";
  /** Change it belongs to: run id, zone id and record id. */
  larian: string;
  zon_id: string;
  rekod_id: string;
  zon: string;
  akaun: string;
  masa_kesan: string;
  masa_keputusan: string;
  saat: number;
  status: "ok" | "gagal" | "lebihan";
  keputusan?: string;
  sebab?: string;
  bukti?: string[];
  tindakan_cadangan?: string;
  dinaikkan?: string;
  alat?: { nama: string; input: string }[];
  dinafikan?: number;
  ralat?: string;
}

export interface Larian {
  id: string;
  mula: string;
  tamat: string;
  status: "asas" | "ok" | "gagal" | "dilangkau";
  /** Failed run: what went wrong. Skipped run: `meterai` (no sealed account), `baki` (credit below dana.henti_baki) or `kredit_ejen` (agent out of credit, tenant not topped up since); absent = nothing due. */
  sebab?: string;
  /** Tenant balance in whole credits, read at the start of the run. */
  baki?: number;
  /** The watcher topped its own agent up during this run (pengawal.isi_sendiri). */
  isi?: { jumlah: number; perlu: number; kali?: number };
  /** Reads made again after Terminal 3's per-minute limit refused them (pengawal.had_maks). */
  had_minit?: number;
  zon: number;
  rekod: number;
  perubahan: number;
  tetapan?: { zon: number; tls_di_bawah: number };
}

export interface StatePengawal {
  dns_terakhir?: string;
  tetapan_terakhir?: string;
  /** Day (YYYY-MM-DD, UTC) the repeated-failure warning was last sent. */
  amaran_gagal_hari?: string;
  /** Day (YYYY-MM-DD, UTC) each low-balance warning level was last sent. */
  amaran_baki?: { henti?: string; amaran?: string; kredit_ejen?: string };
  /**
   * The watcher's agent ran out of credit and the run could not top it up; `baki` is the tenant
   * balance then. Runs are skipped with no call until the tenant has more.
   */
  kredit_ejen?: { baki: number; masa: string };
  /** Comma list of configured accounts without a sealed token, as last reported. */
  akaun_tanpa_meterai?: string;
  /** Last seen minimum TLS per zone id, so a low value alerts once, not every check. */
  tls?: Record<string, string>;
  /** Triage sessions started today (UTC) and whether today's over-limit summary went out. */
  siasat?: { hari: string; n: number; lebihan: number; amaran: boolean };
}

export class Stor {
  readonly akar: string;
  constructor(akar: string) {
    this.akar = akar;
  }

  private tulisAtom(fail: string, isi: string): void {
    mkdirSync(dirname(fail), { recursive: true, mode: 0o700 });
    const tmp = `${fail}.${process.pid}.tmp`;
    writeFileSync(tmp, isi, { mode: 0o600 });
    renameSync(tmp, fail);
  }

  private tambah(fail: string, baris: unknown): void {
    mkdirSync(dirname(fail), { recursive: true, mode: 0o700 });
    appendFileSync(fail, JSON.stringify(baris) + "\n", { mode: 0o600 });
  }

  failAsas(zonId: string): string {
    return join(this.akar, "asas", `${zonId}.json`);
  }

  bacaAsas(zonId: string): Asas | null {
    const f = this.failAsas(zonId);
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as Asas) : null;
  }

  tulisAsas(a: Asas): void {
    this.tulisAtom(this.failAsas(a.zon_id), JSON.stringify(a, null, 2) + "\n");
  }

  tambahSejarah(p: Perubahan): void {
    this.tambah(join(this.akar, "sejarah.jsonl"), p);
  }

  tambahKeputusan(k: BarisKeputusan): void {
    this.tambah(join(this.akar, "sejarah.jsonl"), k);
  }

  tambahLarian(l: Larian): void {
    this.tambah(join(this.akar, "larian.jsonl"), l);
  }

  /** The last `n` runs, oldest first. */
  larianAkhir(n: number): Larian[] {
    const f = join(this.akar, "larian.jsonl");
    if (!existsSync(f)) return [];
    const baris = readFileSync(f, "utf8").split("\n").filter((x) => x.trim());
    return baris.slice(-n).map((x) => JSON.parse(x) as Larian);
  }

  bacaState(): StatePengawal {
    const f = join(this.akar, "pengawal.json");
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as StatePengawal) : {};
  }

  tulisState(s: StatePengawal): void {
    this.tulisAtom(join(this.akar, "pengawal.json"), JSON.stringify(s, null, 2) + "\n");
  }
}
