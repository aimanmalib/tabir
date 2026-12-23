// One domain check from request to answer: limits first, then a queue, then
// one call to Terminal 3. The name lives in memory while the check runs. It is
// not in any error, count, file or log line here.
import { existsSync, statSync } from "node:fs";
import { KontrakRalat, KreditRalat, type SemakInput, type SemakRespons } from "../../cli/src/klien.ts";
import { kenaHadMinit } from "../../cli/src/had-minit.ts";
import type { KonfigSemak } from "../../cli/src/konfig.ts";
import type { Kira, Saluran } from "./kira.ts";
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
  /** The door the check came through, for the count only. */
  saluran: Saluran;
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
  tolak: (e: Ditolak) => void;
  isyarat?: AbortSignal;
}

const JAM = 3_600_000;
const HARI = 24 * JAM;
const MINIT = 60_000;

/** The reason a visitor is told. Anything unexpected is `gagal`, and its text goes nowhere. */
export function sebabRalat(e: unknown): Sebab {
  if (e instanceof Ditolak) return e.kod;
  if (e instanceof KreditRalat) return "kredit";
  if (kenaHadMinit(e)) return "sibuk";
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
  /** No check starts before this: Terminal 3 has just refused one for its per-minute limit. */
  private tahan = -Infinity;
  private pemasa: NodeJS.Timeout | undefined;

  constructor(o: PilihanPenyemak) {
    this.o = o;
  }

  /** Limits that hold for everybody, in the order a visitor should hear of them. */
  private pintu(): void {
    const { k, kira } = this.o;
    const kini = this.o.sekarang();
    if (existsSync(k.henti_fail)) throw new Ditolak("henti");
    if (k.laluan.jeda_ms === 0 && this.pengawal(kini)) throw new Ditolak("pengawal", k.laluan.cuba_ms);
    if (kira.semakanHariIni() >= k.had.sehari) throw new Ditolak("had_hari", HARI - (kini % HARI));
  }

  /**
   * Whether the watcher has the larger share of the limit now. It leaves a
   * mark while it runs; a mark older than `maks_ms` is from a run that died.
   * The minutes before a run count too, because the limit looks back over the
   * last minute.
   */
  private pengawal(kini: number): boolean {
    const l = this.o.k.laluan;
    const umur = kini - (statSync(l.fail, { throwIfNoEntry: false })?.mtimeMs ?? -Infinity);
    if (umur < l.maks_ms) return true;
    const minit = new Date(kini).getUTCMinutes();
    return l.minit.some(([dari, ke]) => minit >= dari && minit <= ke);
  }

  /** Pause between two starts: longer beside a watcher run (ADR-0029). */
  private jeda(kini: number): number {
    const { had, laluan } = this.o.k;
    return this.pengawal(kini) ? Math.max(had.jeda_ms, laluan.jeda_ms) : had.jeda_ms;
  }

  /** How long the check at place `n` of the queue has to wait, as things stand now. */
  private tunggu(n: number, kini: number): number {
    const jeda = this.jeda(kini);
    return Math.max(0, this.mulaAkhir + jeda - kini, this.tahan - kini) + n * jeda;
  }

  /** The refusal for a wait longer than `masa_ms`, or nothing when the wait is short enough. */
  private terlaluLama(n: number, kini: number): Ditolak | undefined {
    const ms = this.tunggu(n, kini);
    if (ms <= this.o.k.had.masa_ms) return undefined;
    return new Ditolak(this.pengawal(kini) ? "pengawal" : "sibuk", ms);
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
    const lama = this.terlaluLama(this.barisan.length, this.o.sekarang());
    if (lama) return Promise.reject(lama);
    return new Promise((mula, tolak) => {
      this.barisan.push({ mula, tolak, ...(isyarat ? { isyarat } : {}) });
      this.gerak();
    });
  }

  /** Start the next waiting check when a slot is free and the pause has passed. */
  private gerak(): void {
    if (this.pemasa || this.berjalan >= this.o.k.had.serentak) return;
    while (this.barisan[0]?.isyarat?.aborted) this.barisan.shift()!.mula();
    const kini = this.o.sekarang();
    // A watcher run that began, or a refusal by Terminal 3, may have made the wait too long for those at the back.
    for (let n = this.barisan.length - 1; n >= 0; n--) {
      const lama = this.terlaluLama(n, kini);
      if (!lama) break;
      this.barisan.pop()!.tolak(lama);
    }
    if (this.barisan.length === 0) return;
    const tunggu = this.tunggu(0, kini);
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
    /** Undo what the limits counted, for a call Terminal 3 never ran. */
    let batal: (() => void) | undefined;
    try {
      // The wait may have run into a stop or the last check of the day.
      this.pintu();
      this.o.kira.tambahSemakan();
      const masa = this.o.sekarang();
      this.sejam.set(c, [...(this.sejam.get(c) ?? []), masa]);
      batal = () => {
        this.tahan = this.o.sekarang() + MINIT;
        const milik = this.sejam.get(c) ?? [];
        const i = milik.indexOf(masa);
        if (i >= 0) this.sejam.set(c, milik.toSpliced(i, 1));
        this.o.kira.batalSemakan();
      };
      const r = await Promise.race([
        this.o.panggil({ domain, sumber: p.sumber }).then((jawapan) => {
          // Counted here, so a call that lands after its visitor stopped waiting is counted like the log counts it.
          this.o.kira.tambahSaluran(p.saluran, p.sumber === "ujian", masa);
          return jawapan;
        }),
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
      if (kod === "sibuk") batal?.();
      throw e instanceof Ditolak ? e : new Ditolak(kod, kod === "sibuk" ? MINIT : undefined);
    } finally {
      clearTimeout(had);
      this.berjalan--;
      this.gerak();
    }
  }
}
