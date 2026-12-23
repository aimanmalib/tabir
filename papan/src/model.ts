// Dashboard data: what the generator reads (Sumber) and the counts it draws (DataPapan).
// Sources hold zone names in the watcher's records; DataPapan keeps counts only.
import type { Guna } from "../../cli/src/log.ts";
import { pendekDid } from "../../cli/src/konteks.ts";
import { kumpulAlat, type DataAlat, type SumberAlat } from "./alat.ts";
import { EJEN_AWAM, type DataSemak, type SumberSemak } from "./semak.ts";
import type { DataPantau } from "./pantau.ts";
import { kiraRekod, nilaiPemilikan, type Pemilikan, type ZonDibaca } from "./pemilikan.ts";

export const KEPUTUSAN = ["dijangka", "perlu_semak", "mencurigakan", "belum"] as const;
export type Keputusan = (typeof KEPUTUSAN)[number];
export type StatusLarian = "asas" | "ok" | "gagal" | "dilangkau";

/** Raw inputs. `null` means the source was not available; the page then says so instead of showing zero. */
export interface Sumber {
  /** True for the bundled sample; the page shows a sample-data notice. */
  contoh?: boolean;
  dijana: string;
  ejen: { peranan: string; did: string }[];
  /** Calls per (day, agent, function), as `tabir guna` reports them. */
  guna: Guna[] | null;
  /**
   * Terminal 3's own count of agent calls over the window's complete UTC days
   * (`t3`), next to the activity-log rows for the same days (`log`).
   * `terpotong`: the log read stopped at its row cap. Absent in older files.
   */
  /** `pantau` = the rows among `log` made by watch agents, which the chart leaves out. */
  semakan?: { dari: string; hingga: string; t3: number; log: number; pantau?: number; terpotong: boolean } | null;
  /** Lines of larian.jsonl (one per watcher run). */
  larian: {
    masa: string; status: StatusLarian; zon: number;
    /** Why a run was skipped or failed (`kredit_ejen`, `baki`, ...). Absent in older files. */
    sebab?: string;
    /** Tenant balance read at the start of the run. Absent in older files. */
    baki?: number;
    /** Credits the watcher moved to its own agent during the run, and how many top-ups that took. */
    isi?: { jumlah: number; kali: number; perlu?: number };
  }[] | null;
  /** The role the watcher runs as: its top-ups (larian `isi`) belong to that agent. Absent in older files. */
  pengawal?: string;
  /** Lines of sejarah.jsonl: changes, and triage outcomes (`baris: "keputusan"`). */
  sejarah: Record<string, unknown>[] | null;
  periksa: { masa: string; padanan: number } | null;
  akaun: number | null;
  kekerapan: { dns_minit: number; tetapan_jam: number };
  /** Organisation and tenant DIDs from the setup record. Absent in older files. */
  identiti?: { org?: string; penyewa?: string };
  /** Tenant credit balance at the end of the newest watcher run that read it. */
  kredit?: { baki: number; masa: string } | null;
  /** Newest agent call in the activity log window: its sequence number, so a reader with access can find it. */
  terakhir?: { seq_no: number; masa: string } | null;
  /**
   * Outside operators funded on a written request (`tabir operator`, ADR-0020), and the activity-log rows in the
   * window whose actor is one of them. Absent in older files.
   */
  operator?: { did: string[]; panggilan: number };
  /** Zone ids the watcher read in its last complete DNS run (P8a). Absent in older files and the sample. */
  zonDibaca?: ZonDibaca[] | null;
  /** One zone's records from the watcher's newest run and its call on the log (the tool frame). Absent in older files. */
  alat?: SumberAlat | null;
  /** The public domain check, counted from the log. Absent before it is set up. */
  semak?: SumberSemak;
  /** Domains watched for other people, as counts. Absent before the first request. */
  pantau?: DataPantau;
}

/** Measured cost of one contract read, from the config (`papan.kos_baca`), with the day it was measured. */
export interface KosBaca {
  kredit: number | null;
  diukur: string;
}

export interface DataPapan {
  contoh: boolean;
  dijana: string;
  /** Day keys (YYYY-MM-DD, UTC), oldest first. */
  hari: string[];
  /**
   * Per agent: calls in the window, credits estimated as calls × the measured cost of a read, or of a check for the
   * public check's agent (null without a cost), and credits actually moved to it: top-ups in the watcher's run log,
   * or the one transfer made when the public check was set up (null = not recorded for this agent).
   */
  ejen: { peranan: string; did: string; jumlah: number; anggaran: number | null; dipindah: number | null }[];
  /** Calls per role per day, aligned with `hari`; null when the activity log was unavailable. */
  guna: { peranan: string; sehari: number[] }[] | null;
  dinafikanSehari: number[] | null;
  dinafikan: number | null;
  /**
   * Refused calls split by cause, matched day by day to the watcher's runs with a top-up: `isi` = runs that went on
   * after it (one refusal per top-up), `kecil` = runs that still failed after it (each top-up plus the refused retry),
   * `lain` = the rest, which the logs do not explain. `ukuran` = the size of one top-up and what Terminal 3 asked for,
   * when every failed run shares them and the top-up was the smaller. Null without an activity log.
   */
  penolakan: { isi: number; kecil: number; lain: number; ukuran: { isi: number; perlu: number } | null } | null;
  /** Credits moved to agents in recorded top-ups over the window, and how many top-ups. Null without a run log. */
  pindahan: { kredit: number; kali: number } | null;
  /**
   * The watcher's first run, when it falls inside the window: its day, the runs it skipped for credit before its
   * first complete run, the day of the last of them, and the most the tenant held at them (whole credits).
   */
  mula: { hari: string; sampai: string | null; dijeda: number; bakiMaks: number | null } | null;
  /** Activity log versus Terminal 3's own count; null when the count was not read. */
  semakan: { dari: string; hingga: string; t3: number; log: number; pantau: number; sepadan: boolean } | null;
  zon: number | null;
  /** Zones that hold DNS records today, and those records; null while the last run's baselines are incomplete. */
  zon_berekod: number | null;
  rekod: number | null;
  akaun: number | null;
  larianTerakhir: { masa: string; status: StatusLarian } | null;
  perubahan: (Record<Keputusan, number> & { jumlah: number }) | null;
  periksa: { masa: string; padanan: number } | null;
  kekerapan: { dns_minit: number; tetapan_jam: number };
  /** Organisation and tenant, short DIDs; null when the setup record was not available. */
  identiti: { org: string | null; penyewa: string | null };
  kredit: { baki: number | null; masa: string | null; kos: number | null; diukur: string | null };
  terakhir: { seq_no: number; masa: string } | null;
  /** Outside operators: how many, their short DIDs, and their calls in the log window (null = none recorded, never a guess). */
  operator: { bilangan: number; did: string[]; panggilan: number | null };
  /** Zones by owner from `papan.pemilikan`: counts only; null = no valid config (the page then shows no line). */
  pemilikan: Pemilikan | null;
  /** The tool frame: record types, flags and TTLs of one zone and the run's log line; null = no frame. */
  alat: DataAlat | null;
  /** The public domain check: visitors' checks and our own tests apart; null = none in the window. */
  semak: DataSemak | null;
  /** Domains watched for other people; null = nobody has asked yet. */
  pantau: DataPantau | null;
}

const HARI_MS = 86_400_000;

export function senaraiHari(dijana: string, n: number): string[] {
  const akhir = Date.parse(dijana.slice(0, 10) + "T00:00:00Z");
  return Array.from({ length: n }, (_, i) => new Date(akhir - (n - 1 - i) * HARI_MS).toISOString().slice(0, 10));
}

function kiraPerubahan(sejarah: Record<string, unknown>[], dari: string): DataPapan["perubahan"] {
  const kunci = (b: Record<string, unknown>) => `${b.larian}\u0000${b.zon_id}\u0000${b.rekod_id ?? ""}`;
  const keputusan = new Map<string, string>();
  for (const b of sejarah) {
    if (b.baris === "keputusan" && b.status === "ok" && typeof b.keputusan === "string") keputusan.set(kunci(b), b.keputusan);
  }
  const k = { jumlah: 0, dijangka: 0, perlu_semak: 0, mencurigakan: 0, belum: 0 };
  for (const b of sejarah) {
    if (b.baris === "keputusan" || typeof b.masa !== "string" || b.masa.slice(0, 10) < dari) continue;
    const rekod = (b.selepas ?? b.sebelum) as { id?: string } | null | undefined;
    const kep = keputusan.get(kunci({ ...b, rekod_id: rekod?.id ?? "" }));
    k.jumlah++;
    k[(KEPUTUSAN as readonly string[]).includes(kep ?? "") ? (kep as Keputusan) : "belum"]++;
  }
  return k;
}

/**
 * Watcher top-ups inside the window, per run: refusals each run accounts for per day (a run that went on = one per
 * top-up; a run that failed after its top-up = one per top-up plus the refused retry), credits and count in total.
 * Null without a run log or a watcher role.
 */
function kiraIsi(s: Sumber, hari: string[], indeks: Map<string, number>): {
  cukup: number[]; kecil: number[]; kredit: number; kali: number; ukuran: { isi: number; perlu: number } | null;
} | null {
  if (!s.larian || !s.pengawal) return null;
  const cukup = hari.map(() => 0);
  const kecil = hari.map(() => 0);
  const saiz = new Set<string>();
  let kredit = 0;
  let kaliJumlah = 0;
  for (const l of s.larian) {
    const i = indeks.get(l.masa.slice(0, 10));
    if (i === undefined || !l.isi) continue;
    // Older lines have no count: a line with a top-up had at least one.
    const kali = Math.max(1, Math.floor(l.isi.kali) || 1);
    kaliJumlah += kali;
    kredit += l.isi.jumlah;
    if (l.status === "gagal") {
      kecil[i] = (kecil[i] ?? 0) + kali + 1;
      saiz.add(`${l.isi.jumlah / kali}:${l.isi.perlu ?? ""}`);
    } else {
      cukup[i] = (cukup[i] ?? 0) + kali;
    }
  }
  let ukuran: { isi: number; perlu: number } | null = null;
  if (saiz.size === 1) {
    const [isi, perlu] = [...saiz][0]!.split(":").map(Number) as [number, number];
    if (perlu > 0 && isi < perlu) ukuran = { isi, perlu };
  }
  return { cukup, kecil, kredit, kali: kaliJumlah, ukuran };
}

/** Refusals per day matched to the runs that account for them; never more than were refused that day. */
function pecahPenolakan(dinafikanSehari: number[], isi: ReturnType<typeof kiraIsi>): NonNullable<DataPapan["penolakan"]> {
  const p = { isi: 0, kecil: 0, lain: 0, ukuran: isi?.ukuran ?? null };
  dinafikanSehari.forEach((n, i) => {
    const a = Math.min(n, isi?.cukup[i] ?? 0);
    const b = Math.min(n - a, isi?.kecil[i] ?? 0);
    p.isi += a;
    p.kecil += b;
    p.lain += n - a - b;
  });
  if (p.kecil === 0) p.ukuran = null;
  return p;
}

/**
 * The watcher's start, from its run log, when its first run is inside the window (the chart is empty before it):
 * the runs it skipped for credit before its first complete run, the day of the last of them, and the most the
 * tenant held at those runs.
 */
function mulaPengawal(larian: NonNullable<Sumber["larian"]>, dari: string): DataPapan["mula"] {
  const susun = [...larian].sort((a, b) => (a.masa < b.masa ? -1 : a.masa > b.masa ? 1 : 0));
  const pertama = susun[0];
  if (!pertama || pertama.masa.slice(0, 10) < dari) return null;
  const lengkap = susun.find((l) => l.status === "ok" || l.status === "asas");
  const dijeda = susun.filter((l) => (!lengkap || l.masa < lengkap.masa)
    && l.status === "dilangkau" && (l.sebab === "kredit_ejen" || l.sebab === "baki"));
  const baki = dijeda.flatMap((l) => (typeof l.baki === "number" && Number.isFinite(l.baki) ? [l.baki] : []));
  return {
    hari: pertama.masa.slice(0, 10),
    sampai: dijeda.length ? dijeda[dijeda.length - 1]!.masa.slice(0, 10) : null,
    dijeda: dijeda.length,
    bakiMaks: baki.length ? Math.floor(Math.max(...baki)) : null,
  };
}

export function kumpul(
  s: Sumber, nHari: number, kos: KosBaca = { kredit: null, diukur: "" }, pemilikan?: unknown, alatBaris = 4,
): DataPapan {
  const hari = senaraiHari(s.dijana, nHari);
  const indeks = new Map(hari.map((h, i) => [h, i]));
  const perananEjen = s.ejen.map((e) => e.peranan);

  let guna: DataPapan["guna"] = null;
  let dinafikanSehari: number[] | null = null;
  const jumlahEjen = new Map<string, number>();
  if (s.guna) {
    const peta = new Map(perananEjen.map((p) => [p, hari.map(() => 0)]));
    dinafikanSehari = hari.map(() => 0);
    for (const g of s.guna) {
      const i = indeks.get(g.hari);
      if (i === undefined) continue;
      let baris = peta.get(g.peranan);
      if (!baris) peta.set(g.peranan, (baris = hari.map(() => 0)));
      baris[i] = (baris[i] ?? 0) + g.jumlah;
      dinafikanSehari[i] = (dinafikanSehari[i] ?? 0) + g.dinafikan;
      jumlahEjen.set(g.peranan, (jumlahEjen.get(g.peranan) ?? 0) + g.jumlah);
    }
    guna = [...peta].map(([peranan, sehari]) => ({ peranan, sehari }));
  }

  const semuaLarian = s.larian ?? [];
  const larian = semuaLarian.filter((l) => l.status !== "dilangkau");
  const akhir = larian.reduce<(typeof larian)[number] | undefined>((a, l) => (!a || l.masa > a.masa ? l : a), undefined);
  // A run lists every zone before it reads them, so a run that stopped part-way (out of credit) still counted them.
  const lengkap = larian.filter((l) => l.zon > 0);
  const zonAkhir = lengkap.reduce<(typeof larian)[number] | undefined>((a, l) => (!a || l.masa > a.masa ? l : a), undefined);

  const isi = kiraIsi(s, hari, indeks);
  const rekod = kiraRekod(s.zonDibaca, zonAkhir?.zon ?? null);
  const dinafikan = dinafikanSehari ? dinafikanSehari.reduce((a, b) => a + b, 0) : null;

  return {
    contoh: s.contoh === true,
    dijana: s.dijana,
    hari,
    ejen: s.ejen.map((e) => {
      const jumlah = jumlahEjen.get(e.peranan) ?? 0;
      const awam = e.peranan === EJEN_AWAM;
      const seunit = awam ? s.semak?.data?.kos.kredit ?? null : kos.kredit;
      return {
        peranan: e.peranan, did: pendekDid(e.did), jumlah,
        anggaran: s.guna && seunit !== null ? jumlah * seunit : null,
        dipindah: awam ? s.semak?.dana ?? null : isi && e.peranan === s.pengawal ? isi.kredit : null,
      };
    }),
    guna,
    dinafikanSehari,
    dinafikan,
    penolakan: dinafikanSehari ? pecahPenolakan(dinafikanSehari, isi) : null,
    pindahan: isi ? { kredit: isi.kredit, kali: isi.kali } : null,
    mula: mulaPengawal(semuaLarian, hari[0] ?? ""),
    semakan: s.semakan
      ? {
        dari: s.semakan.dari, hingga: s.semakan.hingga, t3: s.semakan.t3, log: s.semakan.log,
        pantau: s.semakan.pantau ?? 0,
        sepadan: !s.semakan.terpotong && s.semakan.t3 === s.semakan.log,
      }
      : null,
    zon: zonAkhir ? zonAkhir.zon : null,
    zon_berekod: rekod?.zon_berekod ?? null,
    rekod: rekod?.rekod ?? null,
    akaun: s.akaun,
    larianTerakhir: akhir ? { masa: akhir.masa, status: akhir.status } : null,
    // The watcher writes the history file only when it finds a change: no file after a run that compared = none found.
    perubahan: s.sejarah ? kiraPerubahan(s.sejarah, hari[0] ?? "")
      : larian.some((l) => l.status === "ok" && l.masa.slice(0, 10) >= (hari[0] ?? "")) ? kiraPerubahan([], "") : null,
    periksa: s.periksa,
    kekerapan: s.kekerapan,
    identiti: {
      org: s.identiti?.org ? pendekDid(s.identiti.org) : null,
      penyewa: s.identiti?.penyewa ? pendekDid(s.identiti.penyewa) : null,
    },
    kredit: {
      baki: s.kredit ? Math.floor(s.kredit.baki) : null,
      masa: s.kredit ? s.kredit.masa : null,
      kos: kos.kredit,
      diukur: kos.kredit === null ? null : kos.diukur || null,
    },
    terakhir: s.terakhir ?? null,
    operator: {
      bilangan: s.operator?.did.length ?? 0,
      did: (s.operator?.did ?? []).map(pendekDid),
      panggilan: s.operator && s.operator.panggilan > 0 ? s.operator.panggilan : null,
    },
    pemilikan: nilaiPemilikan(s.zonDibaca?.map((z) => z.id), pemilikan).kiraan,
    alat: kumpulAlat(s.alat, alatBaris),
    semak: s.semak?.data ?? null,
    pantau: s.pantau ?? null,
  };
}

/** Zone names that appear in the sources; the generator makes sure none of them reaches the page. */
export function namaZon(s: Sumber): string[] {
  const nama = new Set<string>();
  for (const b of s.sejarah ?? []) if (typeof b.zon === "string" && b.zon) nama.add(b.zon);
  if (s.alat?.zon) nama.add(s.alat.zon);
  return [...nama];
}
