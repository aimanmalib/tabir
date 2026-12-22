// Entry point: parse arguments, build the run context, dispatch, translate errors.
import { parseArgs } from "node:util";
import { penterjemah, pilihBahasa, type Terjemah } from "./bahasa.ts";
import { perintahDana, perintahInit } from "./dana.ts";
import { perintahDns, perintahPurge, perintahTetapan, perintahZon } from "./cf.ts";
import { KontrakRalat, TabirRalat, type T3Klien } from "./klien.ts";
import { muat, type Konfig } from "./konfig.ts";
import type { Konteks } from "./konteks.ts";
import { klienIsiSendiri } from "./isi.ts";
import { perintahGuna, perintahLog } from "./log.ts";
import { OlokKlien } from "./olok.ts";
import { perintahOperatorSenarai, perintahOperatorTambah } from "./operator.ts";
import { perintahPantauMinta, perintahPantauSenarai, perintahPantauTik, type KlienPantau } from "./pantau.ts";
import { perintahMeterai, perintahPeriksa } from "./rahsia.ts";
import { perintahSediaT3, type PenyediaT3 } from "./sedia.ts";
import { perintahSemak, perintahSemakSedia } from "./semak.ts";
import { bacaRahsiaTersembunyi } from "./tersembunyi.ts";

export interface Io {
  tulis: (teks: string) => void;
  tulisRalat: (teks: string) => void;
  bacaRahsia?: (gesaan: string) => Promise<string>;
  klien?: (k: Konfig) => T3Klien;
  penyedia?: (k: Konfig) => PenyediaT3;
  pantau?: (k: Konfig) => KlienPantau;
  sekarang?: () => number;
  tidur?: (ms: number) => Promise<void>;
}

const PILIHAN = {
  agen: { type: "string" },
  akaun: { type: "string" },
  json: { type: "boolean", default: false },
  jam: { type: "string" },
  hari: { type: "string" },
  purge: { type: "boolean", default: false },
  permintaan: { type: "string" },
  kredit: { type: "string" },
  cuba: { type: "boolean", default: false },
  ujian: { type: "boolean", default: false },
  t3: { type: "boolean", default: false },
  bantuan: { type: "boolean", short: "h", default: false },
  help: { type: "boolean", default: false },
} as const;

function nombor(v: string | undefined, lalai: number, nama: string): number {
  if (v === undefined) return lalai;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new TabirRalat("ralat.nombor", { pilihan: nama, nilai: v }, 2);
  return n;
}

/** The Terminal 3 client for this run: the fixture-backed mock when TABIR_OLOK=1, else the SDK client. */
export async function klienLalai(k: Konfig, env: NodeJS.ProcessEnv, sekarang: () => number): Promise<T3Klien> {
  if (env.TABIR_OLOK === "1") return new OlokKlien(undefined, sekarang);
  const { T3nKlien } = await import("./t3n.ts");
  return new T3nKlien(k);
}

/**
 * Inside a `siasat` triage session (TABIR_AGEN_KUNCI pins the triage agent) a
 * `tabir cf` read whose agent ran dry tops it up once from the tenant and
 * tries again, so the verdict rests on the read and not on an empty agent.
 * Outside a triage session, and for purge, the client is returned as is.
 */
export function klienPerintah(
  klien: T3Klien, k: Konfig, env: NodeJS.ProcessEnv, perintah: string, sub: string | undefined,
  o: { t: Terjemah; tulisRalat: (teks: string) => void; tidur: (ms: number) => Promise<void> },
): T3Klien {
  const agen = k.siasat.agen;
  if (perintah !== "cf" || sub === "purge" || !k.siasat.isi_sendiri || !agen || env.TABIR_AGEN_KUNCI !== agen) return klien;
  return klienIsiSendiri(klien, {
    isi: k.dana.isi, maks: 1, baki: () => klien.bakiPenyewa(), henti_baki: k.dana.henti_baki,
    tunggu: () => o.tidur(k.pengawal.isi_tunggu_ms),
    dicatat: (i) => o.tulisRalat(o.t("siasat.isi_sendiri", { agen, jumlah: i.jumlah, perlu: i.perlu })),
  });
}

async function penyediaLalai(k: Konfig, env: NodeJS.ProcessEnv): Promise<PenyediaT3 & KlienPantau> {
  if (env.TABIR_OLOK === "1") throw new TabirRalat("ralat.olok_tiada_sedia", {}, 2);
  const { T3nPenyedia } = await import("./t3n-sedia.ts");
  return new T3nPenyedia(k);
}

function mesejRalat(t: Terjemah, e: unknown): { mesej: string; kod: number } {
  if (e instanceof KontrakRalat) {
    const kunci = `kontrak.${e.kod}`;
    const teks = t(kunci, { butiran: e.butiran });
    return { mesej: teks === kunci ? t("kontrak.lain", { kod: e.kod, butiran: e.butiran }) : teks, kod: 1 };
  }
  if (e instanceof TabirRalat) return { mesej: t(e.kunci, e.nilai), kod: e.kodKeluar };
  return { mesej: t("ralat.tidak_dijangka", { mesej: e instanceof Error ? e.message : String(e) }), kod: 1 };
}

/** Exit code when the activity log ran past the page cap: the rows printed are not the whole window. */
const KOD_TERPOTONG = 3;

function terpotong(io: Io, t: Terjemah, k: Konfig, ya: boolean): number {
  if (!ya) return 0;
  io.tulisRalat(t("log.terpotong", { halaman: k.log.had_halaman }));
  return KOD_TERPOTONG;
}

export async function jalan(argv: string[], env: NodeJS.ProcessEnv, io: Io): Promise<number> {
  const t = penterjemah(pilihBahasa(env));
  try {
    const { values: v, positionals: p } = parseArgs({ args: argv, options: PILIHAN, allowPositionals: true, strict: true });
    const [perintah, sub, ...lain] = p;
    if (!perintah || v.bantuan || v.help) {
      io.tulis(t("bantuan"));
      return perintah || v.bantuan || v.help ? 0 : 2;
    }
    const k = muat(env);
    const sekarang = io.sekarang ?? Date.now;
    const kx: Konteks = {
      k, t, env, json: v.json, agenBendera: v.agen, tulis: io.tulis,
      klien: klienPerintah(io.klien ? io.klien(k) : await klienLalai(k, env, sekarang), k, env, perintah, sub, {
        t, tulisRalat: io.tulisRalat, tidur: io.tidur ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
      }),
      bacaRahsia: io.bacaRahsia ?? ((g) => bacaRahsiaTersembunyi(g)),
      sekarang,
    };
    const wajib = (x: string | undefined, nama: string): string => {
      if (!x) throw new TabirRalat("ralat.argumen_tiada", { nama }, 2);
      return x;
    };
    const penyedia = () => (io.penyedia ? io.penyedia(k) : penyediaLalai(k, env));
    switch (perintah) {
      case "cf":
        switch (sub) {
          case "zon": await perintahZon(kx, v.akaun); return 0;
          case "dns": await perintahDns(kx, wajib(lain[0], "zon"), v.akaun); return 0;
          case "tetapan": await perintahTetapan(kx, wajib(lain[0], "zon"), v.akaun); return 0;
          case "purge": await perintahPurge(kx, wajib(lain[0], "zon"), lain.slice(1), v.akaun); return 0;
          default: throw new TabirRalat("ralat.perintah_tidak_dikenali", { perintah: `cf ${sub ?? ""}`.trim() }, 2);
        }
      case "log": return terpotong(io, t, k, await perintahLog(kx, nombor(v.jam, k.log.jam, "--jam")));
      case "guna": return terpotong(io, t, k, await perintahGuna(kx, nombor(v.hari, k.guna.hari, "--hari")));
      case "rahsia":
        if (sub !== "meterai") throw new TabirRalat("ralat.perintah_tidak_dikenali", { perintah: `rahsia ${sub ?? ""}`.trim() }, 2);
        await perintahMeterai(kx, wajib(lain[0], "label"), v.purge);
        return 0;
      case "periksa-rahsia": return perintahPeriksa(kx);
      case "dana": await perintahDana(kx, v.cuba); return 0;
      case "operator":
        switch (sub) {
          case "tambah":
            await perintahOperatorTambah(kx, wajib(lain[0], "did"), v.permintaan, nombor(v.kredit, k.operator.kredit, "--kredit"), v.cuba);
            return 0;
          case "senarai": perintahOperatorSenarai(kx); return 0;
          default: throw new TabirRalat("ralat.perintah_tidak_dikenali", { perintah: `operator ${sub ?? ""}`.trim() }, 2);
        }
      case "semak":
        if (sub === "sedia") await perintahSemakSedia(kx, await penyedia());
        else await perintahSemak(kx, wajib(sub, "domain"));
        return 0;
      case "pantau":
        switch (sub) {
          case "tik": return await perintahPantauTik(kx, async () => (io.pantau ? io.pantau(k) : penyediaLalai(k, env)));
          case "minta": perintahPantauMinta(kx, wajib(lain[0], "domain"), v.ujian); return 0;
          case "senarai": perintahPantauSenarai(kx); return 0;
          default: throw new TabirRalat("ralat.perintah_tidak_dikenali", { perintah: `pantau ${sub ?? ""}`.trim() }, 2);
        }
      case "init":
        perintahInit(kx);
        if (v.t3) await perintahSediaT3(kx, await penyedia());
        return 0;
      default: throw new TabirRalat("ralat.perintah_tidak_dikenali", { perintah }, 2);
    }
  } catch (e) {
    if (e instanceof TypeError && "code" in e && String(e.code).startsWith("ERR_PARSE_ARGS")) {
      io.tulisRalat(t("ralat.argumen", { mesej: e.message }));
      return 2;
    }
    const { mesej, kod } = mesejRalat(t, e);
    io.tulisRalat(mesej);
    return kod;
  }
}
