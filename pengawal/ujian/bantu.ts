// Test harness for the watcher: a copy of the mock fixtures that a test may
// edit, a temp config/state home, a controllable clock and recording seams.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { penterjemah } from "../../cli/src/bahasa.ts";
import { KreditRalat, TabirRalat, type BacaInput, type CfRespons } from "../../cli/src/klien.ts";
import { muat } from "../../cli/src/konfig.ts";
import { folderFikstur, OlokKlien } from "../../cli/src/olok.ts";
import { larian } from "../src/jalan.ts";
import type { Tahap } from "../src/notify.ts";
import type { Larian, Perubahan } from "../src/sejarah.ts";

export const ZON_ALPHA = "9ff8eacbbd51ba54e859b8287394bab6";
export const ZON_BETA = "1857e4819f6f8f333990d5540c6be793";
export const MULA = Date.UTC(2026, 10, 16, 12, 17, 0);
export const JAM = 3_600_000;

export class Dunia {
  readonly akar: string;
  readonly fikstur: string;
  readonly konfig: string;
  readonly state: string;
  kini = MULA;
  amaran: { mesej: string; tahap: Tahap }[] = [];
  siasat: Perubahan[] = [];
  urutan: string[] = [];
  tidur: number[] = [];
  ralat: string[] = [];
  panggilan = 0;
  /** Accounts each cf-baca call named, in order. */
  akaunDibaca: string[] = [];
  bakiDibaca = 0;
  /** cf-baca calls the watcher's agent can still pay for; null = unlimited. */
  kreditEjen: number | null = null;
  /** cf-baca attempts (counted from 1 in each run) that Terminal 3 refuses for its per-minute limit. */
  had429: (cubaan: number) => boolean = () => false;
  /** Calls a top-up pays for (sets kreditEjen on isiDana). */
  kreditSelepasIsi = 1000;
  /** Amounts the watcher topped its agent up with. */
  diisi: number[] = [];

  constructor(konfig: object = {}, dasar: object | null = null) {
    this.akar = mkdtempSync(join(tmpdir(), "tabir-pengawal-"));
    this.fikstur = join(this.akar, "fikstur");
    cpSync(folderFikstur({}), this.fikstur, { recursive: true });
    this.konfig = join(this.akar, "konfig");
    this.state = join(this.akar, "state");
    mkdirSync(this.konfig, { recursive: true });
    mkdirSync(this.state, { recursive: true });
    writeFileSync(join(this.konfig, "tabir.json"), JSON.stringify({ akaun: ["utama", "kedua"], ...konfig }));
    if (dasar) writeFileSync(join(this.konfig, "dasar.json"), JSON.stringify(dasar));
    this.meterai(["utama", "kedua"]);
  }

  /** Write the seal hash file with these account labels (fake hashes; the watcher reads the names only). */
  meterai(akaun: string[]): void {
    const c = Object.fromEntries(akaun.map((a) => [`cf_${a}`, { sha256: "0".repeat(64), masa: new Date(MULA).toISOString() }]));
    writeFileSync(join(this.konfig, "cincangan.json"), JSON.stringify(c));
  }

  /** Set the tenant balance the mock returns (whole credits); null = the read fails. */
  bakiPenyewa(tersedia: number | null): void {
    const fail = join(this.fikstur, "baki-penyewa.json");
    if (tersedia === null) rmSync(fail, { force: true });
    else writeFileSync(fail, JSON.stringify({ tersedia }));
  }

  get env(): NodeJS.ProcessEnv {
    return { HOME: this.akar, TABIR_KONFIG_DIR: this.konfig, TABIR_STATE_DIR: this.state };
  }

  failDns(zon: string, akaun = "utama"): string {
    return join(this.fikstur, "cf", akaun, "zones", zon, "dns_records.json");
  }

  /** Edit one zone's DNS fixture in place. */
  ubahDns(zon: string, f: (rekod: Record<string, unknown>[]) => Record<string, unknown>[], akaun = "utama"): void {
    const fail = this.failDns(zon, akaun);
    const r = JSON.parse(readFileSync(fail, "utf8")) as CfRespons;
    r.result = f(r.result as Record<string, unknown>[]);
    writeFileSync(fail, JSON.stringify(r));
  }

  async lari(langkahMs = JAM): Promise<Larian> {
    const k = muat(this.env);
    const olok = new OlokKlien(this.fikstur, () => this.kini);
    const kira = () => this.panggilan++;
    let cubaan = 0;
    const klien = Object.assign(Object.create(olok) as OlokKlien, {
      cfBaca: (agen: string, input: BacaInput) => {
        if (this.had429(++cubaan)) return Promise.reject(new TabirRalat("ralat.t3", { mesej: "HTTP 429" }));
        if (this.kreditEjen !== null) {
          if (this.kreditEjen <= 0) return Promise.reject(new KreditRalat(agen, 0.25, 0.1));
          this.kreditEjen--;
        }
        kira();
        this.akaunDibaca.push(input.akaun);
        return olok.cfBaca(agen, input);
      },
      isiDana: async (_agen: string, jumlah: number) => {
        this.diisi.push(jumlah);
        this.kreditEjen = this.kreditSelepasIsi;
      },
      bakiPenyewa: () => {
        this.bakiDibaca++;
        return olok.bakiPenyewa();
      },
    });
    const l = await larian({
      k, env: this.env, t: penterjemah("ms"), klien,
      beritahu: async (mesej, tahap) => {
        this.amaran.push({ mesej, tahap });
        this.urutan.push(`notify:${tahap}`);
      },
      pelancar: {
        lancar: async (p) => {
          this.siasat.push(p);
          this.urutan.push(`siasat:${p.jenis}`);
        },
      },
      sekarang: () => this.kini,
      tidur: async (ms) => {
        this.tidur.push(ms);
      },
      tulis: () => {},
      tulisRalat: (s) => this.ralat.push(s),
    });
    this.kini += langkahMs;
    return l;
  }

  baca(fail: string): string {
    return readFileSync(join(this.state, fail), "utf8");
  }

  jsonl<T>(fail: string): T[] {
    return this.baca(fail).split("\n").filter((x) => x.trim()).map((x) => JSON.parse(x) as T);
  }

  buang(): void {
    rmSync(this.akar, { recursive: true, force: true });
  }
}
