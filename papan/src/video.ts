// Scene data for the demo film: the dashboard's published counts plus the newest
// agent calls from the Terminal 3 activity log, as receipts (sequence number,
// time, role, short DID, function, outcome). Account labels and the `custom`
// fields of a log row are never copied, and the result goes through the same
// leak guard as the public page, so no frame can show a zone, host or address.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { Aktiviti } from "../../cli/src/klien.ts";
import { pendekDid } from "../../cli/src/konteks.ts";
import { penterjemahJana } from "./jana.ts";
import { PapanBocor, semakData } from "./kawal.ts";
import type { DataPapan } from "./model.ts";

export interface Resit {
  seq_no: number;
  masa: string;
  peranan: string;
  did: string;
  fungsi: string;
  hasil: string;
}

export interface BabakVideo {
  dijana: string;
  angka: {
    zon: number | null;
    akaun: number | null;
    ejen: number;
    panggilan: number | null;
    hari_ini: number | null;
    dinafikan: number | null;
    kos: number | null;
    baki: number | null;
    dns_minit: number;
  };
  ejen: DataPapan["ejen"];
  identiti: DataPapan["identiti"];
  resit: Resit[];
}

const isoSaat = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

/** The `n` newest calls made by the dashboard's agents, newest first. Calls by other actors are left out. */
export function pilihResit(d: Pick<DataPapan, "ejen">, log: Aktiviti[], n: number): Resit[] {
  const peranan = new Map(d.ejen.map((e) => [e.did, e.peranan]));
  return log
    .filter((a) => peranan.has(pendekDid(a.actor)))
    .sort((a, b) => b.seq_no - a.seq_no)
    .slice(0, Math.max(0, n))
    .map((a) => ({
      seq_no: a.seq_no,
      masa: isoSaat(a.timestamp_ms),
      peranan: peranan.get(pendekDid(a.actor)) ?? "",
      did: pendekDid(a.actor),
      fungsi: a.function,
      hasil: a.outcome,
    }));
}

export function babakVideo(d: DataPapan, log: Aktiviti[], n: number, zon: string[] = []): BabakVideo {
  const hariIni = d.guna ? d.guna.reduce((a, g) => a + (g.sehari[g.sehari.length - 1] ?? 0), 0) : null;
  const babak: BabakVideo = {
    dijana: d.dijana,
    angka: {
      zon: d.zon,
      akaun: d.akaun,
      ejen: d.ejen.length,
      panggilan: d.guna ? d.ejen.reduce((a, e) => a + e.jumlah, 0) : null,
      hari_ini: hariIni,
      dinafikan: d.dinafikan,
      kos: d.kredit.kos,
      baki: d.kredit.baki,
      dns_minit: d.kekerapan.dns_minit,
    },
    ejen: d.ejen,
    identiti: d.identiti,
    resit: pilihResit(d, log, n),
  };
  semakData(babak, zon, "babak");
  return babak;
}

/** `node papan/video.js --data <dashboard data> --log <tabir log --json output> --keluar <scene file> [--n 8]`. Returns an exit code. */
export function jalanVideo(argv: string[], env: NodeJS.ProcessEnv = process.env): number {
  const ambil = (k: string) => {
    const i = argv.indexOf(k);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const t = penterjemahJana(env);
  const [data, log, keluar] = [ambil("--data"), ambil("--log"), ambil("--keluar")];
  const n = Number(ambil("--n") ?? 8);
  if (!data || !log || !keluar || !Number.isInteger(n) || n < 1) {
    process.stderr.write(`${t("video.guna", { skrip: "video.js" })}\n`);
    return 2;
  }
  try {
    const d = JSON.parse(readFileSync(data, "utf8")) as DataPapan;
    const l = JSON.parse(readFileSync(log, "utf8")) as Aktiviti[];
    const babak = babakVideo(d, Array.isArray(l) ? l : [], n);
    const f = resolve(keluar);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, JSON.stringify(babak, null, 1) + "\n");
    process.stdout.write(`${f}\n`);
    return 0;
  } catch (e) {
    const mesej = e instanceof PapanBocor
      ? t("video.ditolak", { jenis: t(`jana.jenis_${e.jenis}`), medan: e.medan })
      : t("video.ralat", { mesej: e instanceof Error ? e.message : String(e) });
    process.stderr.write(`${mesej}\n`);
    return 1;
  }
}
