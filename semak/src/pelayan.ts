// The HTTP face of the check: POST JSON `{ "domain": "example.com" }`, answer
// in JSON. `/check/watch/api` takes the three actions of a watch. The name travels in the body so that no proxy writes it to an
// access log, and the line logged here has no name and no address in it.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Bahasa, Terjemah } from "../../cli/src/bahasa.ts";
import type { KonfigSemak } from "../../cli/src/konfig.ts";
import type { Saluran } from "./kira.ts";
import { alamatPelawat, kunciAlamat, type Julat } from "./pelawat.ts";
import { Ditolak, sebabRalat, type Jawapan, type Penyemak, type Permintaan, type Sebab } from "./penyemak.ts";
import { ujianSah } from "./ujian.ts";
import { layanMcp } from "./mcp.ts";
import type { LaciPantau } from "./pantau.ts";

export const LALUAN_API = "/check/api";
/** The same check for agents: a stateless MCP server with one tool. */
export const LALUAN_MCP = "/check/mcp";
/** Watch a domain: ask, read and stop, by page key (ADR-0027). */
export const LALUAN_PANTAU = "/check/watch/api";
export const LALUAN_SIHAT = "/sihat";
/** Our own tests send the token from the state folder, or a mark signed with it, and are then counted as `ujian`. */
export const KEPALA_UJIAN = "x-tabir-ujian";

type Sumber = Permintaan["sumber"];
export type SebabHttp = Sebab | "kaedah" | "tiada" | "bentuk" | "token";

// 503 rather than 502 or 504 for failures behind us: a proxy may replace those two with its own page.
const STATUS: Record<SebabHttp, number> = {
  nama: 400, bentuk: 400, token: 403, tiada: 404, kaedah: 405, had_jam: 429, had_hari: 429, sedang: 429,
  pantau_tiada: 404, pantau_had: 429, pantau_penuh: 503, pantau_tutup: 503,
  sibuk: 503, pengawal: 503, henti: 503, kredit: 503, dns: 503, lambat: 503, gagal: 503,
};

export interface PilihanPelayan {
  penyemak: Pick<Penyemak, "semak">;
  pantau: Pick<LaciPantau, "minta" | "baca" | "henti">;
  /** The watch's daily limit per address, for its sentence. */
  had_pantau: number;
  k: Pick<KonfigSemak, "servis" | "had" | "kontrak">;
  proksi: Julat;
  cloudflare: Julat;
  /** Test token; anything else in the test header is refused, so a mistyped one is never counted as a visitor. */
  token: string;
  t: Record<Bahasa, Terjemah>;
  sekarang: () => number;
  log: (baris: string) => void;
}

export class RalatHttp extends Error {
  readonly kod: SebabHttp;
  constructor(kod: SebabHttp) {
    super(kod);
    this.kod = kod;
  }
}

/** The JSON body, whatever its shape, or `bentuk` when it is not JSON or is longer than `had`. */
export async function badan(req: IncomingMessage, had: number): Promise<unknown> {
  if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) throw new RalatHttp("bentuk");
  const keping: Buffer[] = [];
  let panjang = 0;
  for await (const b of req as AsyncIterable<Buffer>) {
    panjang += b.length;
    if (panjang > had) throw new RalatHttp("bentuk");
    keping.push(b);
  }
  try {
    return JSON.parse(Buffer.concat(keping).toString("utf8")) as unknown;
  } catch {
    // Not kept: a parser message can quote what was sent.
  }
  throw new RalatHttp("bentuk");
}

/** Who asked, as both doors know it. */
export interface Pemanggil {
  pelawat: string;
  /** The door they used. */
  saluran: Saluran;
  /** Value of the test header, if one was sent. */
  tanda: string | string[] | undefined;
  /** Aborted when the caller leaves. */
  isyarat: AbortSignal;
}

/** What a check came to: the answer, or the reason and the sentence for it. */
export type Hasil =
  | { ok: true; jawapan: Jawapan }
  | { ok: false; kod: SebabHttp; mesej: string; cuba?: number };

/** The sentence for a reason, with the limits filled in. */
export function tolak(o: PilihanPelayan, e: unknown, bahasa: Bahasa): Hasil & { ok: false } {
  const kod = e instanceof RalatHttp ? e.kod : sebabRalat(e);
  const cuba = e instanceof Ditolak ? e.cuba : undefined;
  return {
    ok: false, kod, mesej: o.t[bahasa](`servis.${kod}`, { sejam: o.k.had.sejam_pelawat, sehari: o.had_pantau, minit: Math.ceil((cuba ?? 60) / 60) }),
    ...(cuba === undefined ? {} : { cuba }),
  };
}

/** One log line: no name, no address. */
function catat(o: PilihanPelayan, mula: number, hasil: string, sumber: Sumber, saluran: Saluran): void {
  o.log(JSON.stringify({ masa: new Date(mula).toISOString(), hasil, sumber, saluran, ms: o.sekarang() - mula }));
}

/** Ours when the test header is right, a visitor's without one, refused when it is wrong. */
function sumberSah(o: PilihanPelayan, p: Pemanggil, domain: unknown, kini: number): Sumber {
  if (p.tanda === undefined) return "awam";
  if (typeof p.tanda !== "string" || !ujianSah(p.tanda, o.token, domain, kini, o.k.servis.ujian_ms)) throw new RalatHttp("token");
  return "ujian";
}

/**
 * One check for either door. Both share this, so the limits, the counts, the
 * test mark and the log line cannot differ between a visitor and an agent.
 */
export async function semakSatu(o: PilihanPelayan, domain: unknown, p: Pemanggil, bahasa: Bahasa): Promise<Hasil> {
  const mula = o.sekarang();
  let sumber: Sumber = "awam";
  let hasil: Hasil;
  try {
    sumber = sumberSah(o, p, domain, mula);
    hasil = { ok: true, jawapan: await o.penyemak.semak({ domain, pelawat: p.pelawat, sumber, saluran: p.saluran, isyarat: p.isyarat }) };
  } catch (e) {
    hasil = tolak(o, e, bahasa);
  }
  catat(o, mula, p.isyarat.aborted ? "pergi" : hasil.ok ? "ok" : hasil.kod, sumber, p.saluran);
  return hasil;
}

/** The caller behind one request, with a signal that fires if they leave before the answer. */
export function pemanggil(o: PilihanPelayan, req: IncomingMessage, res: ServerResponse, saluran: Saluran): Pemanggil {
  const pergi = new AbortController();
  res.once("close", () => {
    if (!res.writableFinished) pergi.abort();
  });
  return {
    pelawat: kunciAlamat(alamatPelawat(req.socket.remoteAddress, req.headers, o)), saluran,
    tanda: req.headers[KEPALA_UJIAN], isyarat: pergi.signal,
  };
}

/** Headers of every answer. */
export const KEPALA_JAWAPAN = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export function pelayan(o: PilihanPelayan): Server {
  const jawab = (res: ServerResponse, status: number, isi: object, kepala: Record<string, string> = {}) => {
    if (res.destroyed || res.headersSent) return;
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...KEPALA_JAWAPAN, ...kepala });
    res.end(JSON.stringify(isi) + "\n");
  };

  const jawabTolak = (req: IncomingMessage, res: ServerResponse, h: Hasil & { ok: false }) =>
    jawab(res, STATUS[h.kod], { kod: h.kod, mesej: h.mesej, ...(h.cuba === undefined ? {} : { cuba_semula: h.cuba }) }, {
      ...(h.cuba === undefined ? {} : { "Retry-After": String(h.cuba) }),
      ...(h.kod === "kaedah" ? { Allow: "POST" } : {}),
      // An unread body would otherwise be taken for the next request.
      ...(req.complete ? {} : { Connection: "close" }),
    });

  /** Method and body checks, the same for both doors; a request refused here is logged as a visitor's. */
  const terima = async (req: IncomingMessage, res: ServerResponse, saluran: Saluran, had: number, lepas: (isi: unknown) => Promise<void>) => {
    const mula = o.sekarang();
    let isi: unknown;
    try {
      if (req.method !== "POST") throw new RalatHttp("kaedah");
      isi = await badan(req, had);
      if (!isi || typeof isi !== "object") throw new RalatHttp("bentuk");
    } catch (e) {
      const h = tolak(o, e, "en");
      jawabTolak(req, res, h);
      catat(o, mula, h.kod, "awam", saluran);
      return;
    }
    await lepas(isi);
  };

  const api = async (req: IncomingMessage, res: ServerResponse) => {
    const p = pemanggil(o, req, res, "web");
    await terima(req, res, p.saluran, o.k.servis.had_bait, async (isi) => {
      const { domain, bahasa } = isi as Record<string, unknown>;
      const h = await semakSatu(o, domain, p, bahasa === "ms" ? "ms" : "en");
      if (h.ok) jawab(res, 200, h.jawapan);
      else jawabTolak(req, res, h);
    });
  };

  /** The three actions of a watch. The log line names the action only: no key, no domain. */
  const pantau = async (req: IncomingMessage, res: ServerResponse) => {
    const p = pemanggil(o, req, res, "web");
    await terima(req, res, p.saluran, o.k.servis.had_bait, async (isi) => {
      const mula = o.sekarang();
      const { tindakan, domain, kunci, bahasa } = isi as Record<string, unknown>;
      let sumber: Sumber = "awam";
      let hasil: string;
      try {
        let j: object;
        if (tindakan === "minta") {
          sumber = sumberSah(o, p, domain, mula);
          j = o.pantau.minta({ domain, pelawat: p.pelawat, sumber });
        } else if (tindakan === "baca") j = o.pantau.baca(kunci);
        else if (tindakan === "henti") j = o.pantau.henti(kunci);
        else throw new RalatHttp("bentuk");
        jawab(res, 200, j);
        hasil = `pantau_${tindakan}`;
      } catch (e) {
        const h = tolak(o, e, bahasa === "ms" ? "ms" : "en");
        jawabTolak(req, res, h);
        hasil = h.kod;
      }
      catat(o, mula, hasil, sumber, p.saluran);
    });
  };

  const mcp = async (req: IncomingMessage, res: ServerResponse) => {
    const p = pemanggil(o, req, res, "mcp");
    await terima(req, res, p.saluran, o.k.servis.had_bait_mcp, async (isi) => {
      try {
        await layanMcp(o, req, res, isi, p);
      } catch (e) {
        // The error's own text stays here: it may quote what was sent.
        jawabTolak(req, res, tolak(o, e, "en"));
      }
    });
  };

  const s = createServer((req, res) => {
    const laluan = (req.url ?? "").split("?")[0];
    if (laluan === LALUAN_SIHAT) jawab(res, 200, { ok: true });
    else if (laluan === LALUAN_API) void api(req, res);
    else if (laluan === LALUAN_MCP) void mcp(req, res);
    else if (laluan === LALUAN_PANTAU) void pantau(req, res);
    else jawab(res, 404, { kod: "tiada", mesej: o.t.en("servis.tiada") });
  });
  s.requestTimeout = o.k.servis.baca_ms;
  s.headersTimeout = o.k.servis.baca_ms;
  return s;
}
