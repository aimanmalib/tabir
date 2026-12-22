// The HTTP face of the check: POST JSON `{ "domain": "example.com" }`, answer
// in JSON. The name travels in the body so that no proxy writes it to an
// access log, and the line logged here has no name and no address in it.
import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Bahasa, Terjemah } from "../../cli/src/bahasa.ts";
import type { KonfigSemak } from "../../cli/src/konfig.ts";
import { alamatPelawat, kunciAlamat, type Julat } from "./pelawat.ts";
import { Ditolak, sebabRalat, type Penyemak, type Sebab } from "./penyemak.ts";

export const LALUAN_API = "/check/api";
export const LALUAN_SIHAT = "/sihat";
/** Our own tests send the token from the state folder here, and are then counted as `ujian`. */
export const KEPALA_UJIAN = "x-tabir-ujian";

type SebabHttp = Sebab | "kaedah" | "tiada" | "bentuk" | "token";

// 503 rather than 502 or 504 for failures behind us: a proxy may replace those two with its own page.
const STATUS: Record<SebabHttp, number> = {
  nama: 400, bentuk: 400, token: 403, tiada: 404, kaedah: 405, had_jam: 429, had_hari: 429, sedang: 429,
  sibuk: 503, pengawal: 503, henti: 503, kredit: 503, dns: 503, lambat: 503, gagal: 503,
};

export interface PilihanPelayan {
  penyemak: Pick<Penyemak, "semak">;
  k: Pick<KonfigSemak, "servis" | "had">;
  proksi: Julat;
  cloudflare: Julat;
  /** Test token; anything else in the test header is refused, so a mistyped one is never counted as a visitor. */
  token: string;
  t: Record<Bahasa, Terjemah>;
  sekarang: () => number;
  log: (baris: string) => void;
}

class RalatHttp extends Error {
  readonly kod: SebabHttp;
  constructor(kod: SebabHttp) {
    super(kod);
    this.kod = kod;
  }
}

async function badan(req: IncomingMessage, had: number): Promise<Record<string, unknown>> {
  if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) throw new RalatHttp("bentuk");
  const keping: Buffer[] = [];
  let panjang = 0;
  for await (const b of req as AsyncIterable<Buffer>) {
    panjang += b.length;
    if (panjang > had) throw new RalatHttp("bentuk");
    keping.push(b);
  }
  try {
    const v: unknown = JSON.parse(Buffer.concat(keping).toString("utf8"));
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    // Not kept: a parser message can quote what was sent.
  }
  throw new RalatHttp("bentuk");
}

const cap = (s: string) => createHash("sha256").update(s).digest();

export function pelayan(o: PilihanPelayan): Server {
  const jawab = (res: ServerResponse, status: number, isi: object, kepala: Record<string, string> = {}) => {
    if (res.destroyed || res.headersSent) return;
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...kepala,
    });
    res.end(JSON.stringify(isi) + "\n");
  };

  const semak = async (req: IncomingMessage, res: ServerResponse) => {
    const mula = o.sekarang();
    let bahasa: Bahasa = "en";
    let sumber: "awam" | "ujian" = "awam";
    let kod: SebabHttp | "ok" = "ok";
    const pergi = new AbortController();
    res.once("close", () => {
      if (!res.writableFinished) pergi.abort();
    });
    try {
      if (req.method !== "POST") throw new RalatHttp("kaedah");
      const token = req.headers[KEPALA_UJIAN];
      if (token !== undefined) {
        if (typeof token !== "string" || !timingSafeEqual(cap(token), cap(o.token))) throw new RalatHttp("token");
        sumber = "ujian";
      }
      const isi = await badan(req, o.k.servis.had_bait);
      if (isi.bahasa === "ms") bahasa = "ms";
      const pelawat = kunciAlamat(alamatPelawat(req.socket.remoteAddress, req.headers, o));
      jawab(res, 200, await o.penyemak.semak({ domain: isi.domain, pelawat, sumber, isyarat: pergi.signal }));
    } catch (e) {
      kod = e instanceof RalatHttp ? e.kod : sebabRalat(e);
      const cuba = e instanceof Ditolak ? e.cuba : undefined;
      jawab(res, STATUS[kod], {
        kod,
        mesej: o.t[bahasa](`servis.${kod}`, { sejam: o.k.had.sejam_pelawat, minit: Math.ceil((cuba ?? 60) / 60) }),
        ...(cuba === undefined ? {} : { cuba_semula: cuba }),
      }, {
        ...(cuba === undefined ? {} : { "Retry-After": String(cuba) }),
        ...(kod === "kaedah" ? { Allow: "POST" } : {}),
        // An unread body would otherwise be taken for the next request.
        ...(req.complete ? {} : { Connection: "close" }),
      });
    }
    o.log(JSON.stringify({ masa: new Date(mula).toISOString(), hasil: pergi.signal.aborted ? "pergi" : kod, sumber, ms: o.sekarang() - mula }));
  };

  const s = createServer((req, res) => {
    const laluan = (req.url ?? "").split("?")[0];
    if (laluan === LALUAN_SIHAT) jawab(res, 200, { ok: true });
    else if (laluan === LALUAN_API) void semak(req, res);
    else jawab(res, 404, { kod: "tiada", mesej: o.t.en("servis.tiada") });
  });
  s.requestTimeout = o.k.servis.baca_ms;
  s.headersTimeout = o.k.servis.baca_ms;
  return s;
}
