// Counts that must survive a restart: checks made, visitors and watches asked for today.
// Three files in one folder: `hari.json` (private to the service, replaced each
// day), and two the dashboard reads, counts only: visitors per day, and checks
// per day by the door they came through (ADR-0033).
import { createHmac, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

interface Hari {
  /** UTC day these counts belong to. */
  hari: string;
  /** Random salt of the day. It is dropped with the hashes when the day ends. */
  garam: string;
  /** Checks sent to Terminal 3 today, ours included: they cost the same credits. */
  semakan: number;
  /** Salted hashes of today's visitors. */
  pelawat: string[];
  /** Watches asked for today, by salted hash. Absent = none. */
  pantau?: Record<string, number>;
}

/** The door a check came through: the page, or the MCP address for agents. */
export type Saluran = "web" | "mcp";
type IkutSaluran = Record<Saluran, number>;

interface FailSaluran {
  /** UTC day the two doors were first counted apart. */
  mula: string;
  /** Checks from outside, by UTC day. */
  hari: Record<string, IkutSaluran>;
  /** Our own tests, over all days. */
  ujian: IkutSaluran;
}

function baca<T>(fail: string): T | null {
  try {
    return JSON.parse(readFileSync(fail, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

function tulis(fail: string, nilai: unknown): void {
  const sementara = `${fail}.${process.pid}.tmp`;
  writeFileSync(sementara, JSON.stringify(nilai) + "\n", { mode: 0o600 });
  renameSync(sementara, fail);
}

export class Kira {
  private h: Hari;
  private readonly failHari: string;
  private readonly failPelawat: string;
  private readonly failSaluran: string;
  private readonly sekarang: () => number;

  /** Throws when the folder cannot be used: without a stored count there is no daily limit. */
  constructor(failHari: string, failPelawat: string, failSaluran: string, sekarang: () => number) {
    this.failHari = failHari;
    this.failPelawat = failPelawat;
    this.failSaluran = failSaluran;
    this.sekarang = sekarang;
    for (const f of [failHari, failPelawat, failSaluran]) mkdirSync(dirname(f), { recursive: true, mode: 0o700 });
    const lama = baca<Partial<Hari>>(failHari);
    this.h = lama && typeof lama.hari === "string" && typeof lama.garam === "string" && Number.isInteger(lama.semakan) && Array.isArray(lama.pelawat)
      ? (lama as Hari) : this.kosong();
    this.pusing();
    tulis(failHari, this.h);
    if (!baca<unknown>(failSaluran)) tulis(failSaluran, { mula: this.hariIni(), hari: {}, ujian: { web: 0, mcp: 0 } } satisfies FailSaluran);
  }

  private hariIni = () => new Date(this.sekarang()).toISOString().slice(0, 10);

  private kosong(): Hari {
    return { hari: this.hariIni(), garam: randomBytes(32).toString("hex"), semakan: 0, pelawat: [] };
  }

  /** A new UTC day starts from nothing: new salt, no hashes. */
  private pusing(): void {
    if (this.h.hari !== this.hariIni()) this.h = this.kosong();
  }

  cincang(kunci: string): string {
    this.pusing();
    return createHmac("sha256", this.h.garam).update(kunci).digest("hex").slice(0, 32);
  }

  semakanHariIni(): number {
    this.pusing();
    return this.h.semakan;
  }

  /** Count one check BEFORE it is sent. A failed write throws, and the check is then not sent. */
  tambahSemakan(): void {
    this.pusing();
    tulis(this.failHari, { ...this.h, semakan: this.h.semakan + 1 });
    this.h.semakan++;
  }

  /** Take one check back: Terminal 3 refused it before it ran, so nothing was spent. */
  batalSemakan(): void {
    this.pusing();
    if (this.h.semakan === 0) return; // counted before midnight
    tulis(this.failHari, { ...this.h, semakan: this.h.semakan - 1 });
    this.h.semakan--;
  }

  pantauHariIni(kunci: string): number {
    return this.h.pantau?.[this.cincang(kunci)] ?? 0;
  }

  /** Count one watch BEFORE its request is written, for the same reason. */
  tambahPantau(kunci: string): void {
    const c = this.cincang(kunci);
    const pantau = { ...this.h.pantau, [c]: (this.h.pantau?.[c] ?? 0) + 1 };
    tulis(this.failHari, { ...this.h, pantau });
    this.h.pantau = pantau;
  }

  /** Count one check that Terminal 3 ran, by its door, on the day it was sent. */
  tambahSaluran(saluran: Saluran, ujian: boolean, masa: number): void {
    const f = baca<FailSaluran>(this.failSaluran)!;
    const hari = new Date(masa).toISOString().slice(0, 10);
    const kiraan = ujian ? f.ujian : (f.hari[hari] ??= { web: 0, mcp: 0 });
    kiraan[saluran]++;
    tulis(this.failSaluran, f);
  }

  /** Count a visitor whose check was answered, once a day. */
  tambahPelawat(kunci: string): void {
    const c = this.cincang(kunci);
    if (this.h.pelawat.includes(c)) return;
    this.h.pelawat.push(c);
    tulis(this.failHari, this.h);
    const lama = baca<unknown>(this.failPelawat);
    const setiap = lama && typeof lama === "object" && !Array.isArray(lama) ? lama : {};
    tulis(this.failPelawat, { ...setiap, [this.h.hari]: this.h.pelawat.length });
  }
}
