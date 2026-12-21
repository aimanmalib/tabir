// The tool frame under the hero: what `tabir cf dns <zone>` returned for one zone in the watcher's newest run, read
// from the watcher's own baseline file, and the watcher's newest call of that run as Terminal 3 logged it.
// Real output only: no completed run = no frame. The zone, every record name and every record value stay in the
// sources; the published data keeps the record type, proxied flag and TTL, and the page writes ZON_GANTI instead.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Aktiviti } from "../../cli/src/klien.ts";
import { esc } from "./carta.ts";

/** What the page writes in place of the zone name. Not a hostname, so the leak check passes it. */
export const ZON_GANTI = "example-zone";

/** Sources (never published): the zone name stays here so the generator can make sure it does not leak. */
export interface SumberAlat {
  zon: string;
  /** The run the baseline was written by. */
  larian: { mula: string; tamat: string };
  /** Records as the watcher stored them, minus their values (never read into the sources). */
  rekod: { apeks: boolean; jenis: string; proxied: boolean; ttl: number }[];
  /** Newest call of the watcher's agent inside that run, from the activity log; null when the log has none. */
  log: { seq_no: number; masa: string; fungsi: string; keputusan: string } | null;
  /** The watcher's agent's calls in the log inside that run. */
  panggilan: number;
}

/** Published: types, flags and TTLs only, and how many records were left out of the frame. */
export interface DataAlat {
  masa: string;
  rekod: { apeks: boolean; jenis: string; proxied: boolean; ttl: number }[];
  jumlah: number;
  lebih: number;
  log: SumberAlat["log"];
  panggilan: number;
}

type Larian = Record<string, unknown>;
const isoS = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

/**
 * The newest completed run's widest baseline (most records; ties by zone id), and the watcher agent's calls inside
 * that run's time span. Null without a completed run, a baseline written by it, or the agent's DID.
 */
export function bacaAlat(state: string, larian: Larian[] | null, entri: Aktiviti[], did: string | undefined): SumberAlat | null {
  const siap = (larian ?? []).filter((l) => (l.status === "ok" || l.status === "asas")
    && typeof l.id === "string" && typeof l.mula === "string" && typeof l.tamat === "string");
  const akhir = siap.reduce<Larian | undefined>((a, l) => (!a || String(l.tamat) > String(a.tamat) ? l : a), undefined);
  const folder = join(state, "asas");
  if (!akhir || !did || !existsSync(folder)) return null;
  let pilih: { zon_id: string; zon: string; rekod: Record<string, unknown>[] } | null = null;
  for (const f of readdirSync(folder).filter((n) => n.endsWith(".json")).sort()) {
    let a: Record<string, unknown>;
    try {
      a = JSON.parse(readFileSync(join(folder, f), "utf8")) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (a.dikemas !== akhir.id || typeof a.zon !== "string" || !Array.isArray(a.rekod)) continue;
    const rekod = a.rekod as Record<string, unknown>[];
    if (!pilih || rekod.length > pilih.rekod.length) pilih = { zon_id: String(a.zon_id), zon: a.zon, rekod };
  }
  if (!pilih) return null;
  const zon = pilih.zon.toLowerCase();
  const dari = Date.parse(String(akhir.mula));
  const hingga = Date.parse(String(akhir.tamat));
  const dalam = entri.filter((e) => e.actor.toLowerCase() === did.toLowerCase() && e.timestamp_ms >= dari && e.timestamp_ms <= hingga);
  const baru = dalam.reduce<Aktiviti | undefined>((a, e) => (!a || e.seq_no > a.seq_no ? e : a), undefined);
  return {
    zon: pilih.zon,
    larian: { mula: String(akhir.mula), tamat: String(akhir.tamat) },
    rekod: pilih.rekod.map((r) => ({
      apeks: String(r.nama ?? "").toLowerCase() === zon,
      jenis: String(r.jenis ?? ""),
      proxied: r.proxied === true,
      ttl: Number(r.ttl ?? 0) || 0,
    })),
    log: baru ? { seq_no: baru.seq_no, masa: isoS(baru.timestamp_ms), fungsi: baru.function, keputusan: baru.outcome } : null,
    panggilan: dalam.length,
  };
}

/** Published frame data: at most `baris` records (config `papan.alat_baris`), never a name or a value. */
export function kumpulAlat(s: SumberAlat | null | undefined, baris: number): DataAlat | null {
  if (!s || s.rekod.length === 0) return null;
  const n = Math.max(1, Math.floor(baris) || 1);
  const rekod = s.rekod.slice(0, n).map(({ apeks, jenis, proxied, ttl }) => ({ apeks, jenis, proxied, ttl }));
  return {
    masa: s.larian.tamat.replace(/\.\d+Z$/, "Z"), rekod, jumlah: s.rekod.length, lebih: s.rekod.length - rekod.length,
    log: s.log, panggilan: s.panggilan,
  };
}

/** Columns padded the way the CLI prints a table (header, dashes, rows). */
function jadual(kepala: string[], baris: string[][]): string[] {
  const lebar = kepala.map((h, i) => Math.max(h.length, ...baris.map((b) => (b[i] ?? "").length)));
  const garis = (s: string[]) => s.map((v, i) => v.padEnd(lebar[i] ?? 0)).join("  ").trimEnd();
  return [garis(kepala), garis(lebar.map((n) => "-".repeat(n))), ...baris.map(garis)];
}

type T = (k: string, n?: Record<string, string | number>) => string;

/** The frame, or "" when there is no frame data. `t` returns plain text; everything is escaped here. */
export function binaAlat(a: DataAlat | null, o: { t: T; nombor: (n: number) => string; zon: number | null }): string {
  if (!a) return "";
  // Hidden values are padded with a placeholder as long as the word, so columns line up, then swapped for the word.
  const sorok = o.t("alat.sorok");
  const SOROK = "\u0002";
  const nama = (apeks: boolean) => (apeks ? ZON_GANTI : `\u2022\u2022\u2022.${ZON_GANTI}`);
  const baris = jadual(
    ["lajur.nama", "lajur.jenis", "lajur.kandungan", "lajur.proxied", "lajur.ttl"].map((k) => o.t(`alat.${k}`)),
    a.rekod.map((r) => [nama(r.apeks), r.jenis, SOROK.repeat(sorok.length), o.t(r.proxied ? "alat.ya" : "alat.tidak"), String(r.ttl)]),
  ).map((l) => esc(l).replace(new RegExp(`${SOROK}+`, "g"), `<span class="sorok">${esc(sorok)}</span>`)
    .replace(/\u2022\u2022\u2022/g, '<span class="sorok">\u2022\u2022\u2022</span>'));
  const log = a.log;
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  return `<section class="bahagian bingkai-alat" aria-labelledby="alat-tajuk">
  <h2 id="alat-tajuk">${t("alat.tajuk")}</h2>
  <figure>
    <div class="terminal gulung" tabindex="0" role="region" aria-label="${t("alat.label")}">
<pre><code><span class="arahan"><span class="prom" aria-hidden="true">$ </span>tabir cf dns ${ZON_GANTI}</span>
${baris.join("\n")}${a.lebih > 0 ? `\n<span class="sorok">${t(a.lebih === 1 ? "alat.lebih_satu" : "alat.lebih", { n: o.nombor(a.lebih) })}</span>` : ""}</code></pre>
${!log ? "" : `<p class="t3-baris"><span class="t3-label">${t("alat.log")}</span> <code>seq ${esc(String(log.seq_no))}  ${esc(log.masa.replace("T", " "))}  ${esc(log.fungsi)}  ${esc(log.keputusan)}</code></p>`}
    </div>
    <figcaption>${t("alat.nota", { zon: o.zon === null ? "?" : o.nombor(o.zon), masa: o.t("masa.utc", { masa: a.masa.slice(0, 16).replace("T", " ") }), n: o.nombor(a.jumlah) })}${
      log ? ` ${t(a.panggilan === 1 ? "alat.nota_log_satu" : "alat.nota_log", { n: o.nombor(a.panggilan) })}` : ""}</figcaption>
  </figure>
</section>`;
}
