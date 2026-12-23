// Files of the domain watch (ADR-0026). Two folders with different trust:
// `folder` is shared with the public service, so whatever lies in it is
// outside data and is checked again before use; `state` and `kunci_folder`
// are on this host only. A domain name lives in the request file and nowhere
// else, so deleting that file (and the result) forgets it.
import { createHash, randomBytes } from "node:crypto";
import {
  closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmdirSync,
  statSync, unlinkSync, utimesSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { namaDomain } from "../../semak/src/nama.ts";
import type { SemakRespons } from "./klien.ts";
import type { KonfigPantau } from "./konfig.ts";
import type { DaftarTelegram } from "./pantau-telegram.ts";

export type SumberPantau = "awam" | "ujian";
export type LaluanPantau = "A" | "B";

/** One request as the public service writes it. `id` is the SHA-256 of the page key; the key itself is never stored. */
export interface PermintaanPantau {
  id: string;
  domain: string;
  masa: string;
  sumber: SumberPantau;
}

/** A watched domain on this host. It names no domain. */
export interface EntriPantau {
  id: string;
  sumber: SumberPantau;
  laluan: LaluanPantau;
  /** The request's own agent; null = the public check's agent reads for it (route B past its slots). */
  did: string | null;
  mula: string;
  tamat: string;
  /** Credits sent to its agent so far, and how many of the transfers were refills. */
  dana: number;
  isi: number;
  panggilan: number;
  /** Set up and ready to read. */
  sedia: boolean;
  /** Next time (Unix ms) anything is tried for it. */
  seterusnya: number;
  /** Out of credit with no refill left: no further call until it ends. */
  habis?: true;
}

/** What is kept of a watch that ended: enough for the counts, nothing that leads back to the page or the domain. */
export type TamatPantau = Pick<EntriPantau, "sumber" | "laluan" | "did" | "panggilan">;

export interface DaftarPantau {
  aktif: EntriPantau[];
  tamat: TamatPantau[];
}

/** One line of `did.json`: the agents made for watches, for the dashboard and the entry form. */
export interface DidPantau {
  did: string;
  sumber: SumberPantau;
  aktif: boolean;
  panggilan: number;
}

/** A call the public check's agent made for a watch: only when, so the dashboard can take it out of the visitors' count. */
export interface PanggilanAwam {
  mula: number;
  tamat: number;
  sumber: SumberPantau;
}

/** Telegram messages of a watch: on, or ended by the chat. A code works once, so an ended one stays ended. */
export type TelegramPantau = "ada" | "tamat";

/** The page's own data. `perubahan` lists which parts changed and when, newest first. */
export interface HasilPantau {
  status: "ok" | "gagal" | "habis";
  /** Time of the newest answer; absent until there is one. */
  masa?: string;
  semakan?: SemakRespons;
  perubahan: { masa: string; bahagian: string[] }[];
  /** Last known value of each part, so an unanswered question is not taken for a change. */
  asas: Record<string, string>;
  /** Absent until a chat was connected. */
  telegram?: TelegramPantau;
  seterusnya: string;
  tamat: string;
}

/** An agent's key file, with how far its setup has come: a run that died part-way continues from here. */
export interface KunciPantau {
  did: string;
  kunci: string;
  key_id: string;
  dana?: number;
  izin?: true;
}

/** The id a page key is stored under. */
export const idKunci = (kunci: string): string => createHash("sha256").update(kunci).digest("hex");

const ID = /^[0-9a-f]{64}$/;
const HAD_BAIT = 1024;
/** Name of a prepared agent of our own, taken by the next test request. */
const SIMPANAN = "ujian";

type KonfigStor = Pick<KonfigPantau, "folder" | "kunci_folder" | "state">;

export class StorPantau {
  private readonly k: KonfigStor;

  constructor(k: KonfigStor) {
    this.k = k;
  }

  private awam = (jenis: "permintaan" | "hasil" | "henti") => join(this.k.folder, jenis);

  /** A shared folder that is really a folder: a link put in its place must not lead writes or deletes elsewhere. */
  private pasti(jenis: "permintaan" | "hasil" | "henti"): string {
    const dir = this.awam(jenis);
    mkdirSync(this.k.folder, { recursive: true, mode: 0o700 });
    if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir, { mode: 0o700 });
    for (const d of [this.k.folder, dir]) if (!lstatSync(d).isDirectory()) throw new Error("the watch folder is not a folder");
    return dir;
  }

  sedia(): void {
    for (const j of ["permintaan", "hasil", "henti"] as const) this.pasti(j);
    for (const d of [this.k.state, this.k.kunci_folder]) mkdirSync(d, { recursive: true, mode: 0o700 });
  }

  /** Remove one directory entry, never what a link points to. */
  private buang(p: string): void {
    const s = lstatSync(p, { throwIfNoEntry: false });
    if (!s) return;
    if (s.isDirectory()) rmdirSync(p);
    else unlinkSync(p);
  }

  private tulis(p: string, nilai: unknown): void {
    const sementara = join(p, "..", `.${randomBytes(8).toString("hex")}.tmp`);
    writeFileSync(sementara, JSON.stringify(nilai) + "\n", { mode: 0o600, flag: "wx" });
    renameSync(sementara, p);
  }

  /** A request, or null when any part of the file is not what the service writes. */
  permintaan(id: string): PermintaanPantau | null {
    if (!ID.test(id)) return null;
    let fd: number;
    try {
      // NONBLOCK so that a pipe put here cannot hold the run; NOFOLLOW so that a link is refused.
      fd = openSync(join(this.pasti("permintaan"), `${id}.json`), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    } catch {
      return null;
    }
    try {
      const s = fstatSync(fd);
      if (!s.isFile() || s.size > HAD_BAIT) return null;
      const v = JSON.parse(readFileSync(fd, "utf8")) as Record<string, unknown> | null;
      if (!v || typeof v !== "object") return null;
      const { domain, masa, sumber } = v;
      if (v.id !== id || typeof domain !== "string" || namaDomain(domain) !== domain) return null;
      if (typeof masa !== "string" || !Number.isFinite(Date.parse(masa)) || (sumber !== "awam" && sumber !== "ujian")) return null;
      return { id, domain, masa, sumber };
    } catch {
      return null;
    } finally {
      closeSync(fd);
    }
  }

  /** Every valid request, oldest first. Anything else in the folder is removed, except files still being written (dot names). */
  semuaPermintaan(): PermintaanPantau[] {
    const dir = this.pasti("permintaan");
    const sah: PermintaanPantau[] = [];
    for (const n of readdirSync(dir)) {
      if (n.startsWith(".")) continue;
      const p = n.endsWith(".json") ? this.permintaan(n.slice(0, -5)) : null;
      if (p) sah.push(p);
      else this.cubaBuang(join(dir, n));
    }
    return sah.sort((a, b) => Date.parse(a.masa) - Date.parse(b.masa) || (a.id < b.id ? -1 : 1));
  }

  /** A folder with something in it stays; it is not a request and is passed over every time. */
  private cubaBuang(p: string): void {
    try {
      this.buang(p);
    } catch {
      // Left where it is.
    }
  }

  tulisPermintaan(p: PermintaanPantau): void {
    this.tulis(join(this.pasti("permintaan"), `${p.id}.json`), p);
  }

  /** The visitor pressed Stop: domain and result go now, and the mark tells the host to end the watch and delete the key. */
  hentikan(id: string): void {
    if (!ID.test(id)) return;
    this.buang(join(this.pasti("permintaan"), `${id}.json`));
    this.buang(join(this.pasti("hasil"), `${id}.json`));
    writeFileSync(join(this.pasti("henti"), id), "", { mode: 0o600 });
  }

  /** Ids whose visitor pressed Stop. */
  henti(): string[] {
    const dir = this.pasti("henti");
    return readdirSync(dir).filter((n) => {
      if (ID.test(n)) return true;
      if (!n.startsWith(".")) this.cubaBuang(join(dir, n));
      return false;
    });
  }

  selesaiHenti(id: string): void {
    this.buang(join(this.pasti("henti"), id));
  }

  /** Forget one watch: domain, result and key. */
  lupakan(id: string): void {
    this.buang(join(this.pasti("permintaan"), `${id}.json`));
    this.buang(join(this.pasti("hasil"), `${id}.json`));
    this.buang(this.failKunci(id));
  }

  hasil(id: string): HasilPantau | null {
    const p = join(this.pasti("hasil"), `${id}.json`);
    try {
      if (!lstatSync(p).isFile()) return null;
      return JSON.parse(readFileSync(p, "utf8")) as HasilPantau;
    } catch {
      return null;
    }
  }

  tulisHasil(id: string, h: HasilPantau): void {
    this.tulis(join(this.pasti("hasil"), `${id}.json`), h);
  }

  failKunci = (id: string) => join(this.k.kunci_folder, `${id}.json`);

  kunci(id: string): KunciPantau | null {
    const f = this.failKunci(id);
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as KunciPantau) : null;
  }

  tulisKunci(id: string, v: KunciPantau): void {
    this.tulis(this.failKunci(id), v);
  }

  /** Give a test request the agent already prepared for tests, if there is one. */
  gunaSimpanan(id: string): void {
    if (existsSync(this.failKunci(SIMPANAN)) && !existsSync(this.failKunci(id))) renameSync(this.failKunci(SIMPANAN), this.failKunci(id));
  }

  /** An ended test request gives its agent back, so that our tests never need a second one (ADR-0028). */
  pulangSimpanan(id: string): void {
    if (existsSync(this.failKunci(id)) && !existsSync(this.failKunci(SIMPANAN))) renameSync(this.failKunci(id), this.failKunci(SIMPANAN));
  }

  daftar(): DaftarPantau {
    const f = join(this.k.state, "daftar.json");
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as DaftarPantau) : { aktif: [], tamat: [] };
  }

  /** The register, and `did.json` made from it. */
  tulisDaftar(d: DaftarPantau): void {
    this.tulis(join(this.k.state, "daftar.json"), d);
    // One row a DID: the test agent serves one test request after another.
    const baris = new Map<string, DidPantau>();
    const tambah = (e: TamatPantau, aktif: boolean): void => {
      if (!e.did) return;
      const lama = baris.get(e.did);
      baris.set(e.did, { did: e.did, sumber: e.sumber, aktif: aktif || (lama?.aktif ?? false), panggilan: e.panggilan + (lama?.panggilan ?? 0) });
    };
    for (const e of d.tamat) tambah(e, false);
    for (const e of d.aktif) tambah(e, true);
    this.tulis(join(this.k.state, "did.json"), [...baris.values()]);
  }

  telegram(): DaftarTelegram {
    const f = join(this.k.state, "telegram.json");
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as DaftarTelegram) : { seterusnya: 0, sambung: {}, guna: [], hantar: [] };
  }

  tulisTelegram(d: DaftarTelegram): void {
    this.tulis(join(this.k.state, "telegram.json"), d);
  }

  /** A mark for `deploy/pantau.sh`: while it exists, the engine starts every minute to read the bot's messages. */
  tulisTanya(perlu: boolean): void {
    const f = join(this.k.state, "telegram-tanya");
    if (perlu) writeFileSync(f, "", { mode: 0o600 });
    else this.buang(f);
  }

  /** Appended before the register is written: a call missing here would be counted as a visitor's. */
  catatAwam(p: PanggilanAwam): void {
    writeFileSync(join(this.k.state, "awam.jsonl"), JSON.stringify(p) + "\n", { flag: "a", mode: 0o600 });
  }

  /**
   * When the next run has something to do, for `deploy/pantau.sh`, which starts Node only then. The file carries the
   * time this run STARTED, so a request that arrived while it ran is newer than the file and is not missed.
   */
  tulisSeterusnya(bila: number, mula: number): void {
    const f = join(this.k.state, "seterusnya");
    writeFileSync(f, `${Math.ceil(bila / 1000)}\n`, { mode: 0o600 });
    utimesSync(f, mula / 1000, mula / 1000);
  }
}

/** `did.json` for readers outside the engine; empty before the first watch. */
export function bacaDidPantau(state: string): DidPantau[] {
  const f = join(state, "did.json");
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as DidPantau[]) : [];
}

/** Whether a mark file exists and is younger than `maksMs`. */
export function tandaSegar(fail: string, maksMs: number, kini: number): boolean {
  const s = statSync(fail, { throwIfNoEntry: false });
  return s !== undefined && kini - s.mtimeMs < maksMs;
}
