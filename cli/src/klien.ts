// The one seam between the CLI and Terminal 3. `t3n.ts` implements it with the
// SDK; `olok.ts` implements it from recorded fixtures (TABIR_OLOK=1).

export interface CfRespons {
  result: unknown;
  result_info?: { page?: number; per_page?: number; total_pages?: number; count?: number; total_count?: number } | null;
  success: boolean;
  errors: unknown;
  custom?: Record<string, string>;
}

export interface BacaInput {
  akaun: string;
  laluan: string;
  query?: Record<string, string>;
  peranan?: string;
}

export interface PurgeInput {
  akaun: string;
  zon_id: string;
  url: string[];
  peranan?: string;
}

export interface SemakInput {
  domain: string;
  /** `awam` = a visitor asked, `ujian` = our own test. The log counts them apart. */
  sumber: "awam" | "ujian";
}

/** State of one part of a check; `tidak_diketahui` = the DNS question got no usable answer. */
export type StatusSemak = "ada" | "tiada" | "berganda" | "menolak" | "tidak_diketahui";

/** What `semak-domain` found. The parts are absent when the name does not exist (`wujud` false). */
export interface SemakRespons {
  wujud: boolean;
  alamat?: { ipv4: string[]; ipv6: string[] };
  mel?: { status: StatusSemak; pelayan?: string[] };
  spf?: { status: StatusSemak; dasar?: string };
  /** `naik` = labels up the tree where the record was found (0 = the name itself). */
  dmarc?: { status: StatusSemak; dasar?: string; naik?: number };
  caa?: { status: StatusSemak; naik?: number; terhad?: boolean; pengeluar?: string[] };
  dnssec?: StatusSemak;
  /** DNS questions asked, and the parts whose question went unanswered. */
  pertanyaan: number;
  gagal: string[];
  custom?: Record<string, string>;
}

/** Shape of one Terminal 3 activity-log entry, as the CLI uses it. */
export interface Aktiviti {
  seq_no: number;
  timestamp_ms: number;
  actor: string;
  contract: string;
  function: string;
  outcome: string;
  /** `agent` or `human`; the dashboard counts agent calls only. */
  caller_type?: string;
  custom?: Record<string, string>;
}

/** One page of the activity log: newest first, `next_seq` = cursor for the next (older) page, null at the end. */
export interface HalamanAktiviti {
  entri: Aktiviti[];
  next_seq: number | null;
}

/** Options for reading the activity log. */
export interface PilihanLog {
  /** Window end, Unix ms, inclusive. */
  hinggaMs?: number;
  /** Keep only calls made by agents (the rows Terminal 3 counts for the org). */
  ejenSahaja?: boolean;
  /** Most pages to read before giving up (each page is one request); unset = no page cap. */
  halamanMaks?: number;
}

/** Rows read from the activity log, and whether the walk stopped before the window ended. */
export interface HasilLog {
  entri: Aktiviti[];
  /** True when a row or page cap (or a cursor that stopped moving) ended the walk with older rows still in the window. */
  terpotong: boolean;
}

export interface Baki {
  agen: string;
  did: string;
  tersedia: number;
}

export interface T3Klien {
  /** Call `cf-baca` on the tabir-cf contract as the given agent. */
  cfBaca(agen: string, input: BacaInput): Promise<CfRespons>;
  /** Call `cf-purge-url` as the given agent. */
  cfPurge(agen: string, input: PurgeInput): Promise<CfRespons>;
  /** Call `semak-domain` on the tabir-semak contract as the public-check agent. */
  semakDomain(input: SemakInput): Promise<SemakRespons>;
  /** Org activity log since `dariMs`, newest first, all pages up to `had` rows or `pilihan.halamanMaks` pages (tenant key). */
  log(dariMs: number, had: number, pilihan?: PilihanLog): Promise<HasilLog>;
  /** Terminal 3's own count of calls the org's agents made in `[dariMs, hinggaMs)`, whole UTC days (tenant key). */
  kiraAktiviti(dariMs: number, hinggaMs: number): Promise<number>;
  /** Write one value into the tenant `secrets` map (tenant key). */
  meteraiRahsia(nama: string, nilai: string): Promise<void>;
  /** The tenant's own spendable balance, whole credits (tenant key). The agents are funded from it. */
  bakiPenyewa(): Promise<number>;
  /** Spendable balance of each named agent (tenant key). */
  baki(agen: string[]): Promise<Baki[]>;
  /** Move credits from the org to one agent (tenant key). */
  isiDana(agen: string, jumlah: number): Promise<void>;
  /**
   * Add an outside operator to the org, then move `kredit` credits to them from the org's balance
   * (tenant key). Returns the ledger sequence number of the transfer.
   */
  tambahOperator(did: string, kredit: number, nota: string): Promise<{ seq_no: number }>;
}

/**
 * A named contract error. The contract returns `"<code>: <detail>"` with a
 * stable snake_case code; the CLI translates the code through the language file.
 */
export class KontrakRalat extends Error {
  readonly kod: string;
  readonly butiran: string;
  constructor(mesej: string) {
    super(mesej);
    const m = /^([a-z_]+)(?::\s*(.*))?$/s.exec(mesej.trim());
    this.kod = m?.[1] ?? "unknown";
    this.butiran = m?.[2] ?? "";
  }
}

/** Errors raised by the CLI itself (bad usage, missing key, ...), keyed into the language file. */
export class TabirRalat extends Error {
  readonly kunci: string;
  readonly nilai: Record<string, string | number>;
  readonly kodKeluar: number;
  constructor(kunci: string, nilai: Record<string, string | number> = {}, kodKeluar = 1) {
    super(kunci);
    this.kunci = kunci;
    this.nilai = nilai;
    this.kodKeluar = kodKeluar;
  }
}

/**
 * The calling agent's own credit ran out: Terminal 3's metering refused the call
 * before the contract ran (HTTP 403 `InsufficientCredit`). `perlu` is what the
 * call needed and `ada` what the agent had, both in whole credits.
 */
export class KreditRalat extends TabirRalat {
  readonly agen: string;
  readonly perlu: number;
  readonly ada: number;
  constructor(agen: string, perlu: number, ada: number) {
    super("ralat.kredit_ejen", { agen, perlu, ada });
    this.agen = agen;
    this.perlu = perlu;
    this.ada = ada;
  }
}
