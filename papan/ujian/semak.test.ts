// The public check on the dashboard (ADR-0023): the fifth agent is counted, visitors and our own tests
// stay apart, and the sentences about the Cloudflare accounts still speak of the agents that read them.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Aktiviti, HasilLog } from "../../cli/src/klien.ts";
import { muat, type Konfig } from "../../cli/src/konfig.ts";
import { OlokKlien } from "../../cli/src/olok.ts";
import { janaHalaman, janaKeluaran } from "../src/jana.ts";
import { kumpul, type DataPapan } from "../src/model.ts";
import { binaSumber } from "../src/sumber.ts";

const SEKARANG = Date.parse("2026-11-16T16:20:00Z");
const HARI = 86_400_000;
const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const AWAM = did("e");

const baca = (seq: number, masa: number): Aktiviti =>
  ({ seq_no: seq, timestamp_ms: masa, actor: did("a"), contract: "tabir-cf", function: "cf-baca", outcome: "success" });
const semak = (seq: number, masa: number, sumber?: string, extra: Partial<Aktiviti> = {}): Aktiviti => ({
  seq_no: seq, timestamp_ms: masa, actor: AWAM, contract: "tabir-semak", function: "semak-domain", outcome: "success",
  ...(sumber ? { custom: { ejen_peranan: "awam", fungsi: "semak-domain", sumber } } : {}), ...extra,
});

class Palsu extends OlokKlien {
  private readonly senarai: Aktiviti[];
  constructor(senarai: Aktiviti[]) {
    super("/tiada", () => SEKARANG);
    this.senarai = senarai;
  }
  override async log(dariMs: number): Promise<HasilLog> {
    return { entri: this.senarai.filter((e) => e.timestamp_ms >= dariMs), terpotong: false };
  }
  override async kiraAktiviti(dariMs: number, hinggaMs: number): Promise<number> {
    return this.senarai.filter((e) => e.timestamp_ms >= dariMs && e.timestamp_ms < hinggaMs).length;
  }
}

/** Two days: two visitor checks and one test yesterday, one visitor check today, plus calls that are not checks. */
const LOG = [
  semak(9, SEKARANG - 1000, "awam"),
  semak(8, SEKARANG - 2000, "awam", { outcome: "denied" }),
  semak(7, SEKARANG - 3000, "awam", { outcome: "error" }),
  semak(6, SEKARANG - 4000, "lain"),
  semak(5, SEKARANG - 5000),
  baca(4, SEKARANG - 6000),
  semak(3, SEKARANG - HARI, "awam"),
  semak(2, SEKARANG - HARI - 1000, "awam"),
  semak(1, SEKARANG - HARI - 2000, "ujian"),
];

let tmp: string;
let k: Konfig;
const tulis = (fail: string, isi: string) => {
  mkdirSync(dirname(fail), { recursive: true });
  writeFileSync(fail, isi);
};
const sedia = () => tulis(k.semak.did_fail, `${AWAM}\n`);
const data = async (log = LOG): Promise<DataPapan> =>
  kumpul(await binaSumber(new Palsu(log), k, SEKARANG), k.papan.hari, k.papan.kos_baca);

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "tabir-semak-"));
  const konfig = join(tmp, "konfig");
  k = muat({ HOME: tmp, TABIR_KONFIG_DIR: konfig, TABIR_STATE_DIR: join(tmp, "state"), TABIR_KONFIG: join(tmp, "tiada.json") });
  k.papan.hari = 3;
  k.semak.kos = { kredit: 100, diukur: "2026-11-15" };
  tulis(join(konfig, "agen", "pengawal.json"), JSON.stringify({ did: did("a"), kunci: "palsu-bukan-kunci" }));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe("before the public check is set up", () => {
  it("shows the same agents and no check counts", async () => {
    const s = await binaSumber(new Palsu([baca(1, SEKARANG - 1000)]), k, SEKARANG);
    expect(s).not.toHaveProperty("semak");
    const d = kumpul(s, k.papan.hari);
    expect(d.semak).toBeNull();
    expect(d.ejen.map((e) => e.peranan)).toEqual(["pengawal"]);
    for (const h of janaHalaman(s, k)) expect(h.html).not.toContain('class="ej-awam"');
  });

  it("gives the sealed contract its colour on every page that draws the world", async () => {
    const s = await binaSumber(new Palsu(LOG), k, SEKARANG);
    for (const [periksa, kelas] of [[null, "belum"], [{ masa: "2026-11-16T16:00:00Z", padanan: 0 }, "sifar"], [{ masa: "2026-11-16T16:00:00Z", padanan: 2 }, "ada"]] as const) {
      const dunia = janaHalaman({ ...s, periksa }, k).filter((h) => h.html.includes('id="dunia"'));
      expect(dunia.length).toBeGreaterThan(2);
      for (const h of dunia) expect(h.html, h.fail).toContain(`<figure class="dunia wira-${kelas}">`);
    }
  });

  it("ignores a DID file that does not hold one DID", async () => {
    tulis(k.semak.did_fail, "not a did\n");
    expect((await data()).ejen).toHaveLength(1);
  });
});

describe("the public check's agent", () => {
  beforeEach(sedia);

  it("counts visitors' checks apart from our tests, and neither from refused, failed or unlabelled calls", async () => {
    const d = await data();
    expect(d.semak).toMatchObject({ mula: "2026-11-15", semakan: 3, ujian: 1 });
    const awam = d.ejen.find((e) => e.peranan === "awam");
    // Every call of the agent is in its total, so checks and tests can never exceed the log.
    expect(awam).toMatchObject({ jumlah: 8, did: "did:t3n:eeeeee…eeee" });
    expect(d.guna?.find((g) => g.peranan === "awam")?.sehari).toEqual([0, 3, 5]);
  });

  it("is part of the comparison with Terminal 3's own count", async () => {
    expect((await data()).semakan).toMatchObject({ t3: 3, log: 3, sepadan: true });
  });

  it("gives receipts with a log number and a time only, newest first, up to the configured rows", async () => {
    k.semak.papar_baris = 2;
    expect((await data()).semak?.baris).toEqual([
      { seq_no: 9, masa: "2026-11-16T16:19:59Z" }, { seq_no: 3, masa: "2026-11-15T16:20:00Z" },
    ]);
  });

  it("counts visitors per day, never more than that day's checks, and nobody without a usable file", async () => {
    expect((await data()).semak?.pelawat).toBe(0);
    tulis(k.semak.pelawat_fail, JSON.stringify({ "2026-11-01": 40, "2026-11-15": 1, "2026-11-16": 7 }));
    expect((await data()).semak?.pelawat).toBe(2);
    tulis(k.semak.pelawat_fail, "{");
    expect((await data()).semak?.pelawat).toBe(0);
  });

  it("splits the checks by door, never past that day's checks in the log, and leaves the rest as counted before", async () => {
    expect((await data()).semak).toMatchObject({ web: 0, mcp: 0, sebelum: 3, sebelum_hingga: "2026-11-16" });
    const fail = (hari: unknown) => tulis(k.semak.saluran_fail, JSON.stringify({ mula: "2026-11-15", hari, ujian: { web: 9, mcp: 9 } }));
    fail({ "2026-11-15": { web: 0, mcp: 1 }, "2026-11-16": { web: 1, mcp: 0 } });
    expect((await data()).semak).toMatchObject({ semakan: 3, web: 1, mcp: 1, sebelum: 1, sebelum_hingga: "2026-11-15" });
    fail({ "2026-11-15": { web: 1, mcp: 5 }, "2026-11-16": { web: 7, mcp: 7 }, "2026-11-01": { web: 4, mcp: 4 } });
    expect((await data()).semak).toMatchObject({ semakan: 3, web: 2, mcp: 1, sebelum: 0, sebelum_hingga: null });
    tulis(k.semak.saluran_fail, "{");
    expect((await data()).semak).toMatchObject({ web: 0, mcp: 0, sebelum: 3 });
  });

  it("has no counts while the agent has made no check", async () => {
    const d = await data([baca(1, SEKARANG - 1000)]);
    expect(d.semak).toBeNull();
    expect(d.ejen.map((e) => e.peranan)).toEqual(["pengawal", "awam"]);
  });

  it("uses the cost of a check and the transfer made at setup, not the watcher's figures", async () => {
    tulis(k.t3.rekod_fail, JSON.stringify({ semak: { dana: 5000 } }));
    k.papan.kos_baca = { kredit: 41, diukur: "2026-11-15" };
    const d = await data();
    expect(d.ejen.map((e) => [e.peranan, e.anggaran, e.dipindah])).toEqual([["pengawal", 41, null], ["awam", 800, 5000]]);
  });

  it("is counted in the hero, has a desk in the pixel office, and is listed with the agents in both languages", async () => {
    const s = await binaSumber(new Palsu(LOG), k, SEKARANG);
    const muka = Object.fromEntries(janaHalaman(s, k).map((h) => [h.fail, h.html]));
    for (const [fail, nama, ayat] of [["index.html", "public check", "2 agents work through Terminal 3 contracts: 1 on"],
      ["ms/index.html", "semakan awam", "2 ejen bekerja melalui kontrak Terminal 3: 1 pada"]] as const) {
      const html = muka[fail] ?? "";
      const [wira = "", bawah = ""] = html.split('id="angka"');
      expect(wira).toContain(`<p class="wira-ejen">${ayat}`);
      expect(wira).toContain('class="ej-awam"');
      expect(wira).toContain("{&quot;p&quot;:&quot;awam&quot;,&quot;n&quot;:8}");
      expect(bawah).toContain(`<li class="ej-awam"><span class="nama-ejen">${nama}</span><code>`);
    }
    expect(muka["index.html"]).toContain("One public check costs 100 credits, measured on 15 Nov.");
  });

  it("publishes the counts in data.json", async () => {
    const s = await binaSumber(new Palsu(LOG), k, SEKARANG);
    const json = JSON.parse(String(janaKeluaran(s, k).find((f) => f.fail === "data.json")?.isi)) as DataPapan;
    expect(json.semak).toEqual({
      mula: "2026-11-15", semakan: 3, pelawat: 0, web: 0, mcp: 0, sebelum: 3, sebelum_hingga: "2026-11-16", ujian: 1,
      baris: [9, 3, 2].map((n) => ({ seq_no: n, masa: expect.any(String) as string })), kos: { kredit: 100, diukur: "2026-11-15" },
    });
  });

  it("has its own colour in every theme", () => {
    const css = readFileSync(new URL("../src/gaya.css", import.meta.url), "utf8");
    expect(css.match(/--ej-awam: #/g)).toHaveLength(css.match(/--ej-deploy: #/g)?.length ?? 0);
    expect(css).toContain(".ej-awam { --ej: var(--ej-awam); }");
  });
});
