// Dashboard sources from Terminal 3: the activity log is paged to its end,
// agent rows are named by DID, and Terminal 3's own count for the complete
// days is set beside the log so the page can show whether they agree (H5).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Aktiviti, HalamanAktiviti, HasilLog, PilihanLog } from "../../cli/src/klien.ts";
import { muat, type Konfig } from "../../cli/src/konfig.ts";
import { OlokKlien } from "../../cli/src/olok.ts";
import { semuaHalaman } from "../../cli/src/t3n.ts";
import { jalanProses, janaHalaman } from "../src/jana.ts";
import { kumpul } from "../src/model.ts";
import { binaSumber } from "../src/sumber.ts";

const SEKARANG = Date.parse("2026-11-16T16:20:00Z");
const HARI = 86_400_000;
const did = (c: string) => `did:t3n:${c.repeat(40)}`;

function entri(seq: number, masa: number, actor: string, extra: Partial<Aktiviti> = {}): Aktiviti {
  return { seq_no: seq, timestamp_ms: masa, actor, contract: "tabir-cf", function: "cf-baca", outcome: "success", ...extra };
}

/** A Terminal 3 stand-in with a fixed log and a count we choose. */
class Palsu extends OlokKlien {
  readonly panggilanLog: { dariMs: number; had: number; pilihan?: PilihanLog }[] = [];
  readonly panggilanKira: [number, number][] = [];
  private readonly senarai: Aktiviti[];
  private readonly kiraan: (d: number, h: number) => number;
  constructor(senarai: Aktiviti[], kiraan: (d: number, h: number) => number) {
    super("/tiada", () => SEKARANG);
    this.senarai = senarai;
    this.kiraan = kiraan;
  }
  override async log(dariMs: number, had: number, pilihan?: PilihanLog): Promise<HasilLog> {
    this.panggilanLog.push({ dariMs, had, pilihan });
    const semua = this.senarai.filter((e) => e.timestamp_ms >= dariMs);
    return { entri: semua.slice(0, had), terpotong: semua.length > had };
  }
  override async kiraAktiviti(dariMs: number, hinggaMs: number): Promise<number> {
    this.panggilanKira.push([dariMs, hinggaMs]);
    return this.kiraan(dariMs, hinggaMs);
  }
}

let tmp: string;
let k: Konfig;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "tabir-sumber-"));
  const konfig = join(tmp, "konfig");
  mkdirSync(join(konfig, "agen"), { recursive: true });
  mkdirSync(join(tmp, "state"), { recursive: true });
  writeFileSync(join(konfig, "agen", "pengawal.json"), JSON.stringify({ did: did("a"), kunci: "palsu-bukan-kunci" }));
  writeFileSync(join(konfig, "agen", "siasat.json"), JSON.stringify({ did: did("b"), kunci: "palsu-bukan-kunci" }));
  writeFileSync(join(konfig, "cincangan.json"), JSON.stringify({
    cf_utama: { sha256: "0".repeat(64) }, cf_kedua: { sha256: "1".repeat(64) }, cf_purge_utama: { sha256: "2".repeat(64) },
  }));
  k = muat({ HOME: tmp, TABIR_KONFIG_DIR: konfig, TABIR_STATE_DIR: join(tmp, "state"), TABIR_KONFIG: join(tmp, "tiada.json") });
  k.papan.hari = 3;
});

afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe("outside operators", () => {
  it("lists recorded operators and counts only their rows in the log", async () => {
    const luar = did("c");
    writeFileSync(join(k.state, "operator.jsonl"), JSON.stringify({ did: luar, masa: "2026-11-15T00:00:00Z", kredit: 1, permintaan: "x/1", seq_no: 1 }) + "\n");
    const log = [entri(3, SEKARANG - 1000, luar), entri(2, SEKARANG - 2000, did("a")), entri(1, SEKARANG - 3000, luar)];
    const s = await binaSumber(new Palsu(log, () => 0), k, SEKARANG);
    expect(s.operator).toEqual({ did: [luar], panggilan: 2 });
  });
});

describe("reading the activity log", () => {
  it("follows the cursor through short and empty pages until it ends", async () => {
    const halaman: HalamanAktiviti[] = [
      { entri: [entri(9, 9, "x"), entri(8, 8, "x")], next_seq: 7 },
      { entri: [], next_seq: 5 },
      { entri: [entri(5, 5, "x")], next_seq: null },
    ];
    const diminta: (number | undefined)[] = [];
    const r = await semuaHalaman(async (sebelum) => (diminta.push(sebelum), halaman.shift()!), 100);
    expect(r.entri.map((e) => e.seq_no)).toEqual([9, 8, 5]);
    expect(r.terpotong).toBe(false);
    expect(diminta).toEqual([undefined, 7, 5]);
  });

  it("stops at the row cap and when the cursor does not move down", async () => {
    let n = 0;
    const tetap = async (): Promise<HalamanAktiviti> => (n++, { entri: [entri(1, 1, "x")], next_seq: 4 });
    expect(await semuaHalaman(tetap, 100)).toMatchObject({ entri: { length: 2 }, terpotong: true });
    expect(n).toBe(2);
    const banyak = async (_s: number | undefined, had: number): Promise<HalamanAktiviti> =>
      ({ entri: Array.from({ length: had + 5 }, (_, i) => entri(i, i, "x")), next_seq: 1 });
    expect(await semuaHalaman(banyak, 3)).toMatchObject({ entri: { length: 3 }, terpotong: true });
  });

  it("stops at the page cap and says the window was cut short", async () => {
    let n = 0;
    const tanpaHujung = async (s: number | undefined): Promise<HalamanAktiviti> =>
      (n++, { entri: [entri(s ?? 100, 1, "x")], next_seq: (s ?? 100) - 1 });
    expect(await semuaHalaman(tanpaHujung, Infinity, 4)).toMatchObject({ entri: { length: 4 }, terpotong: true });
    expect(n).toBe(4);
    const habis = async (): Promise<HalamanAktiviti> => ({ entri: [entri(1, 1, "x")], next_seq: null });
    expect(await semuaHalaman(habis, Infinity, 1)).toMatchObject({ entri: { length: 1 }, terpotong: false });
  });
});

describe("building the sources", () => {
  const log = [
    entri(4, SEKARANG - 60_000, did("a"), { custom: { ejen_peranan: "pengawal" } }),
    entri(3, SEKARANG - HARI, did("a")),
    entri(2, SEKARANG - HARI - 60_000, did("b"), { outcome: "denied", function: "cf-purge-url" }),
    entri(1, SEKARANG - 2 * HARI, did("b")),
  ];

  it("counts agent calls only, names rows by DID and checks complete days against Terminal 3", async () => {
    const klien = new Palsu(log, () => 3);
    const s = await binaSumber(klien, k, SEKARANG);
    expect(klien.panggilanLog[0]).toEqual({ dariMs: Date.parse("2026-11-14T00:00:00Z"), had: k.papan.had_log, pilihan: { ejenSahaja: true } });
    // Today is not over, so the count stops at midnight UTC.
    expect(klien.panggilanKira).toEqual([[Date.parse("2026-11-14T00:00:00Z"), Date.parse("2026-11-16T00:00:00Z")]]);
    expect(s.semakan).toEqual({ dari: "2026-11-14", hingga: "2026-11-15", t3: 3, log: 3, pantau: 0, terpotong: false });
    expect(s.ejen).toEqual([{ peranan: "pengawal", did: did("a") }, { peranan: "siasat", did: did("b") }]);
    expect(s.guna?.map((g) => [g.hari, g.peranan, g.fungsi, g.jumlah, g.dinafikan])).toEqual([
      ["2026-11-14", "siasat", "cf-baca", 1, 0],
      ["2026-11-15", "pengawal", "cf-baca", 1, 0],
      ["2026-11-15", "siasat", "cf-purge-url", 1, 1],
      ["2026-11-16", "pengawal", "cf-baca", 1, 0],
    ]);
    expect(s.akaun).toBe(2);
    expect(s.larian).toBeNull();
    expect(s.sejarah).toBeNull();
    expect(s.periksa).toEqual({ masa: "2026-11-16T16:20:00Z", padanan: 0 });
    expect(kumpul(s, k.papan.hari).semakan?.sepadan).toBe(true);
  });

  it("marks a disagreement, and a log cut at its cap, as not matching", async () => {
    const beza = await binaSumber(new Palsu(log, () => 5), k, SEKARANG);
    expect(kumpul(beza, k.papan.hari).semakan).toMatchObject({ t3: 5, log: 3, sepadan: false });
    k.papan.had_log = log.length - 1;
    const potong = await binaSumber(new Palsu(log, () => 3), k, SEKARANG);
    expect(potong.semakan?.terpotong).toBe(true);
    expect(kumpul(potong, k.papan.hari).semakan?.sepadan).toBe(false);
  });

  it("reads the watcher's runs and changes, and never puts a zone name on the page", async () => {
    writeFileSync(join(k.state, "larian.jsonl"), [
      { id: "r1", mula: "", tamat: "2026-11-16T15:17:40Z", status: "ok", zon: 7, rekod: 40, perubahan: 1 },
    ].map((x) => JSON.stringify(x)).join("\n") + "\n");
    writeFileSync(join(k.state, "sejarah.jsonl"), JSON.stringify({
      masa: "2026-11-16T15:17:40Z", larian: "r1", akaun: "utama", zon_id: "f".repeat(32), zon: "rahsia-pelanggan.example.test",
      mesti_kelabu: false, jenis: "ditambah", medan: [], sebelum: null, selepas: { id: "1" },
    }) + "\n");
    const s = await binaSumber(new Palsu(log, () => 3), k, SEKARANG);
    expect(s.larian).toEqual([{ masa: "2026-11-16T15:17:40Z", status: "ok", zon: 7 }]);
    const halaman = janaHalaman(s, k);
    expect(halaman.map((h) => h.fail)).toEqual(["index.html", "ms/index.html", "run/index.html", "ms/run/index.html", "check/index.html", "ms/check/index.html", "check/watch/index.html", "ms/check/watch/index.html", "404.html", "ms/404.html"]);
    for (const h of halaman) {
      expect(h.html).not.toContain("rahsia-pelanggan");
      if (!/((run|check)\/|404)/.test(h.fail)) expect(h.html).toContain('class="semakan semakan-sama"');
    }
  });

  it("builds the page with --t3 and keeps the sources only where asked", async () => {
    const env = { HOME: tmp, TABIR_KONFIG_DIR: join(tmp, "konfig"), TABIR_STATE_DIR: join(tmp, "state"), TABIR_KONFIG: join(tmp, "tiada.json"), TABIR_BAHASA: "en" };
    const keluar = join(tmp, "keluar");
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      const rc = await jalanProses(["--t3", "--keluar", keluar, "--simpan-sumber", join(tmp, "s.json")], env, () => new Palsu(log, () => 9), async () => true);
      expect(rc).toBe(0);
      expect(readFileSync(join(keluar, "index.html"), "utf8")).toContain('class="semakan semakan-beza"');
      expect(JSON.parse(readFileSync(join(tmp, "s.json"), "utf8")).semakan.t3).toBe(9);
      expect(err.mock.calls.join("")).toContain("9");
      expect(await jalanProses(["--t3", "--sumber", "x.json"], env)).toBe(2);
    } finally {
      out.mockRestore();
      err.mockRestore();
    }
  });

  it("takes the org and tenant DIDs, the newest call's sequence number and the last tenant balance", async () => {
    writeFileSync(k.t3.rekod_fail, JSON.stringify({ org_did: did("c"), penyewa_did: did("d") }));
    writeFileSync(join(k.state, "larian.jsonl"), [
      { tamat: "2026-11-16T14:00:00Z", status: "ok", zon: 7, baki: 900.5 },
      { tamat: "2026-11-16T15:00:00Z", status: "dilangkau", zon: 0, baki: 800.25 },
      { tamat: "2026-11-16T16:00:00Z", status: "gagal", zon: 0 },
    ].map((x) => JSON.stringify(x)).join("\n") + "\n");
    const s = await binaSumber(new Palsu(log, () => 3), k, SEKARANG);
    expect(s.identiti).toEqual({ org: did("c"), penyewa: did("d") });
    expect(s.terakhir).toEqual({ seq_no: 4, masa: "2026-11-16T16:19:00Z" });
    expect(s.kredit).toEqual({ baki: 800.25, masa: "2026-11-16T15:00:00Z" });
    const d = kumpul(s, k.papan.hari, { kredit: 41, diukur: "2026-11-15" });
    expect(d.kredit).toEqual({ baki: 800, masa: "2026-11-16T15:00:00Z", kos: 41, diukur: "2026-11-15" });
    expect(d.identiti.org).toMatch(/^did:t3n:cccccc…cccc$/);
  });

  it("refuses to publish a live page when no agent has a key, and writes nothing", async () => {
    rmSync(join(tmp, "konfig", "agen"), { recursive: true, force: true });
    const env = { HOME: tmp, TABIR_KONFIG_DIR: join(tmp, "konfig"), TABIR_STATE_DIR: join(tmp, "state"), TABIR_KONFIG: join(tmp, "tiada.json"), TABIR_BAHASA: "en" };
    const ralat: string[] = [];
    const err = vi.spyOn(process.stderr, "write").mockImplementation((c) => (ralat.push(String(c)), true));
    try {
      const rc = await jalanProses(["--t3", "--keluar", join(tmp, "keluar")], env, () => new Palsu(log, () => 3), async () => true);
      expect(rc).toBe(1);
      expect(ralat.join("")).toContain("no Terminal 3 data");
      expect(existsSync(join(tmp, "keluar"))).toBe(false);
    } finally {
      err.mockRestore();
    }
  });
});
