// One domain check from request to answer: limits first, then a queue, then
// one call to Terminal 3. The name lives in memory while the check runs. It is
// not in any error, count, file or log line here.
import { existsSync, statSync } from "node:fs";
import { KontrakRalat, KreditRalat, type SemakInput, type SemakRespons } from "../../cli/src/klien.ts";
import type { KonfigSemak } from "../../cli/src/konfig.ts";
import type { Kira } from "./kira.ts";
import { namaDomain } from "./nama.ts";

/** Why a check was not made. Each has a sentence `servis.<kod>` in the language files. */
export type Sebab =
  | "nama" | "had_jam" | "had_hari" | "sedang" | "sibuk" | "pengawal" | "henti" | "kredit" | "dns" | "lambat" | "gagal"
  | "pantau_tutup" | "pantau_penuh" | "pantau_had" | "pantau_tiada";

export class Ditolak extends Error {
  readonly kod: Sebab;
  /** Seconds until it makes sense to try again. */
  readonly cuba?: number;
  constructor(kod: Sebab, cubaMs?: number) {
    super(kod);
    this.kod = kod;
    if (cubaMs !== undefined) this.cuba = Math.max(1, Math.ceil(cubaMs / 1000));
  }
}

export interface Jawapan {
  /** When the answer came back (UTC). */
  masa: string;
  semakan: SemakRespons;
}

export interface Permintaan {
  domain: unknown;
  /** Visitor key (address, or the /64 of an IPv6 one). Hashed before it is kept. */
  pelawat: string;
  sumber: SemakInput["sumber"];
  /** Aborted when the visitor leaves; a check still waiting is then never sent. */
  isyarat?: AbortSignal;
}

export interface PilihanPenyemak {
  k: Pick<KonfigSemak, "had" | "laluan" | "henti_fail">;
  kira: Kira;
  panggil: (i: SemakInput) => Promise<SemakRespons>;
  sekarang: () => number;
}

interface Menunggu {
  mula: () => void;
  isyarat?: AbortSignal;
}

const JAM = 3_600_000;
const HARI = 24 * JAM;
const MINIT = 60_000;

/** Terminal 3's per-minute limit: one allowance for the whole tenant, the watcher included. */
const HAD_T3 = /\b429\b|per_minute|rate.?limit/i;

/** The reason a visitor is told. Anything unexpected is `gagal`, and its text goes nowhere. */
export function sebabRalat(e: unknown): Sebab {
  if (e instanceof Ditolak) return e.kod;
  if (e instanceof KreditRalat) return "kredit";
  const nilai = (e as { nilai?: { mesej?: unknown } } | null)?.nilai?.mesej;
  if (HAD_T3.test(`${e instanceof Error ? e.message : ""} ${typeof nilai === "string" ? nilai : ""}`)) return "sibuk";
  if (e instanceof KontrakRalat) {
    if (e.kod === "bad_domain") return "nama";
    if (e.kod === "dns_failed" || e.kod === "upstream_error") return "dns";
  }
  return "gagal";
}

export class Penyemak {
  private readonly o: PilihanPenyemak;
  private readonly barisan: Menunggu[] = [];
  /** Visitors with a check waiting or running. */
  private readonly sedang = new Set<string>();
  /** Start times inside the last hour, by hashed visitor. */
  private readonly sejam = new Map<string, number[]>();
  private berjalan = 0;
  private mulaAkhir = -Infinity;
  private pemasa: NodeJS.Timeout | undefined;

  constructor(o: PilihanPenyemak) {
    this.o = o;
  }

  /** Limits that hold for everybody, in the order a visitor should hear of them. */
  private pintu(): void {
    const { k, kira } = this.o;
    const kini = this.o.sekarang();
    if (existsSync(k.henti_fail)) throw new Ditolak("henti");
    const beri = this.masaPengawal(kini);
    if (beri > 0) throw new Ditolak("pengawal", beri);
    if (kira.semakanHariIni() >= k.had.sehari) throw new Ditolak("had_hari", HARI - (kini % HARI));
  }

  /**
   * How long to stay out of the watcher's way, 0 = not at all. The watcher
   * leaves a mark while it runs; a mark older than `maks_ms` is from a run
   * that died. The minutes before a run are kept clear as well, because the
   * limit looks back over the last minute.
   */
  private masaPengawal(kini: number): number {
    const l = this.o.k.laluan;
    const umur = kini - (statSync(l.fail, { throwIfNoEntry: false })?.mtimeMs ?? -Infinity);
    if (umur < l.maks_ms) return l.cuba_ms;
    const minit = new Date(kini).getUTCMinutes();
    return l.minit.some(([dari, ke]) => minit >= dari && minit <= ke) ? l.cuba_ms : 0;
  }

  private hadJam(c: string): void {
    const kini = this.o.sekarang();
    for (const [p, masa] of this.sejam) {
      const baharu = masa.filter((m) => kini - m < JAM);
      if (baharu.length > 0) this.sejam.set(p, baharu);
      else this.sejam.delete(p);
    }
    const milik = this.sejam.get(c) ?? [];
    if (milik.length >= this.o.k.had.sejam_pelawat) throw new Ditolak("had_jam", JAM - (kini - milik[0]!));
  }

  async semak(p: Permintaan): Promise<Jawapan> {
    const domain = namaDomain(p.domain);
    if (domain === null) throw new Ditolak("nama");
    this.pintu();
    const c = this.o.kira.cincang(p.pelawat);
    this.hadJam(c);
    if (this.sedang.has(c)) throw new Ditolak("sedang", this.o.k.had.jeda_ms);
    this.sedang.add(c);
    try {
      await this.giliran(p.isyarat);
      return await this.hantar(domain, p, c);
    } finally {
      this.sedang.delete(c);
    }
  }

  /** Wait for a turn, or refuse at once when the wait would be longer than `masa_ms`. */
  private giliran(isyarat?: AbortSignal): Promise<void> {
    const { jeda_ms, masa_ms } = this.o.k.had;
    const dahulu = Math.max(0, this.mulaAkhir + jeda_ms - this.o.sekarang());
    const anggaran = dahulu + this.barisan.length * jeda_ms;
    if (anggaran > masa_ms) return Promise.reject(new Ditolak("sibuk", anggaran));
    return new Promise((mula) => {
      this.barisan.push({ mula, ...(isyarat ? { isyarat } : {}) });
      this.gerak();
    });
  }

  /** Start the next waiting check when a slot is free and the pause has passed. */
  private gerak(): void {
    if (this.pemasa || this.berjalan >= this.o.k.had.serentak) return;
    while (this.barisan[0]?.isyarat?.aborted) this.barisan.shift()!.mula();
    if (this.barisan.length === 0) return;
    const tunggu = this.mulaAkhir + this.o.k.had.jeda_ms - this.o.sekarang();
    if (tunggu > 0) {
      this.pemasa = setTimeout(() => {
        this.pemasa = undefined;
        this.gerak();
      }, tunggu);
      return;
    }
    this.berjalan++;
    this.mulaAkhir = this.o.sekarang();
    this.barisan.shift()!.mula();
    this.gerak();
  }

  private async hantar(domain: string, p: Permintaan, c: string): Promise<Jawapan> {
    // The visitor left while waiting: gerak() let them out without taking a slot.
    if (p.isyarat?.aborted) throw new Ditolak("gagal");
    let had: NodeJS.Timeout | undefined;
    try {
      // The wait may have run into a stop, the watcher or the last check of the day.
      this.pintu();
      this.o.kira.tambahSemakan();
      this.sejam.set(c, [...(this.sejam.get(c) ?? []), this.o.sekarang()]);
      const r = await Promise.race([
        this.o.panggil({ domain, sumber: p.sumber }),
        new Promise<never>((_, tolak) => {
          had = setTimeout(() => tolak(new Ditolak("lambat")), this.o.k.had.masa_ms);
        }),
      ]);
      if (p.sumber === "awam") this.o.kira.tambahPelawat(p.pelawat);
      const semakan = { ...r };
      delete semakan.custom;
      return { masa: new Date(this.o.sekarang()).toISOString(), semakan };
    } catch (e) {
      const kod = sebabRalat(e);
      throw e instanceof Ditolak ? e : new Ditolak(kod, kod === "sibuk" ? MINIT : undefined);
    } finally {
      clearTimeout(had);
      this.berjalan--;
      this.gerak();
    }
  }
}
