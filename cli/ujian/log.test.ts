import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Aktiviti, HalamanAktiviti, HasilLog, PilihanLog } from "../src/klien.ts";
import { ringkasGuna } from "../src/log.ts";
import { OlokKlien } from "../src/olok.ts";
import { semuaHalaman } from "../src/t3n.ts";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lari, rumahSementara, tokenPalsu, type Rumah } from "./bantu.ts";

let r: Rumah;
beforeEach(() => { r = rumahSementara(); });
afterEach(() => r.buang());

const e = (ms: number, actor: string, fn: string, outcome: string): Aktiviti => ({
  seq_no: ms, timestamp_ms: ms, actor, contract: "tabir-cf", function: fn, outcome, custom: { ejen_peranan: actor },
});

const SEKARANG = Date.UTC(2026, 10, 16, 12, 0, 0);

/** A node that serves `jumlah` rows, one per minute back from now, `saiz` rows a page, through the real cursor walk. */
class Berhalaman extends OlokKlien {
  readonly diminta: (number | undefined)[] = [];
  readonly pilihan: PilihanLog[] = [];
  private readonly jumlah: number;
  private readonly saiz: number;
  constructor(jumlah: number, saiz: number) {
    super("/tiada", () => SEKARANG);
    this.jumlah = jumlah;
    this.saiz = saiz;
  }
  override async log(dariMs: number, had: number, pilihan: PilihanLog = {}): Promise<HasilLog> {
    this.pilihan.push(pilihan);
    const semua = Array.from({ length: this.jumlah }, (_, i) =>
      e(SEKARANG - i * 60_000, "did:t3n:pengawal", "cf-baca", "success")).map((x, i) => ({ ...x, seq_no: this.jumlah - i }))
      .filter((x) => x.timestamp_ms >= dariMs);
    return semuaHalaman(async (sebelum): Promise<HalamanAktiviti> => {
      this.diminta.push(sebelum);
      const baki = semua.filter((x) => sebelum === undefined || x.seq_no < sebelum);
      const halaman = baki.slice(0, this.saiz);
      return { entri: halaman, next_seq: baki.length > this.saiz ? (halaman.at(-1)?.seq_no ?? null) : null };
    }, had, pilihan.halamanMaks);
  }
}

describe("tabir log / guna", () => {
  it("reads every page of the window, past 500 rows", async () => {
    const klien = new Berhalaman(1300, 300);
    const h = await lari(["guna", "--hari", "1", "--json"], r.env, { klien: () => klien });
    expect(h.kod).toBe(0);
    expect(h.ralat).toBe("");
    const g = JSON.parse(h.keluar) as { hari: string; jumlah: number }[];
    expect(g.reduce((n, x) => n + x.jumlah, 0)).toBe(1300);
    expect(klien.diminta).toHaveLength(5);
    const log = JSON.parse((await lari(["log", "--jam", "24", "--json"], r.env, { klien: () => new Berhalaman(1300, 300) })).keluar);
    expect(log).toHaveLength(1300);
  });

  it("warns and exits non-zero when the page cap cuts the window short", async () => {
    const rumah = rumahSementara({ akaun: ["utama"], log: { had_halaman: 2 } });
    try {
      for (const bahasa of ["en", "ms"]) {
        const klien = new Berhalaman(1300, 300);
        const h = await lari(["guna", "--hari", "1", "--json"], { ...rumah.env, TABIR_BAHASA: bahasa }, { klien: () => klien });
        expect(h.kod).toBe(3);
        expect(klien.pilihan[0]?.halamanMaks).toBe(2);
        expect(klien.diminta).toHaveLength(2);
        expect(JSON.parse(h.keluar).reduce((n: number, x: { jumlah: number }) => n + x.jumlah, 0)).toBe(600);
        expect(h.ralat).toMatch(bahasa === "en" ? /Truncated: stopped after 2 pages/ : /Terpotong: berhenti selepas 2 halaman/);
      }
    } finally {
      rumah.buang();
    }
  });

  it("shows only entries inside the --jam window", async () => {
    const satu = JSON.parse((await lari(["log", "--jam", "1", "--json"], r.env)).keluar) as Aktiviti[];
    const sehari = JSON.parse((await lari(["log", "--json"], r.env)).keluar) as Aktiviti[];
    expect(satu.length).toBeGreaterThan(0);
    expect(sehari.length).toBeGreaterThan(satu.length);
    const had = Date.UTC(2026, 10, 16, 11, 0, 0);
    expect(satu.every((x) => x.timestamp_ms >= had)).toBe(true);
  });

  it("counts calls, denials and errors per UTC day, agent and function", () => {
    const hari1 = Date.UTC(2026, 10, 15, 23, 0, 0);
    const hari2 = Date.UTC(2026, 10, 16, 1, 0, 0);
    const g = ringkasGuna([
      e(hari1, "a", "cf-baca", "success"), e(hari2, "a", "cf-baca", "success"),
      e(hari2 + 1, "a", "cf-baca", "error"), e(hari2 + 2, "a", "cf-purge-url", "denied"),
    ]);
    expect(g).toEqual([
      { hari: "2026-11-15", peranan: "a", ejen: "a", fungsi: "cf-baca", jumlah: 1, dinafikan: 0, ralat: 0 },
      { hari: "2026-11-16", peranan: "a", ejen: "a", fungsi: "cf-baca", jumlah: 2, dinafikan: 0, ralat: 1 },
      { hari: "2026-11-16", peranan: "a", ejen: "a", fungsi: "cf-purge-url", jumlah: 1, dinafikan: 1, ralat: 0 },
    ]);
  });

  it("names a configured agent's unlabelled calls by its DID, in guna and log", async () => {
    // A call that failed before the contract labelled it carries no ejen_peranan.
    const tanpa = (ms: number, actor: string, outcome: string): Aktiviti =>
      ({ seq_no: ms, timestamp_ms: ms, actor, contract: "tabir-cf", function: "cf-baca", outcome });
    const g = ringkasGuna([tanpa(SEKARANG, "did:t3n:9f2e71", "error"), e(SEKARANG + 1, "did:t3n:9f2e71", "cf-baca", "success"),
      tanpa(SEKARANG, "did:t3n:luar", "success")], new Map([["did:t3n:9f2e71", "siasat"]]));
    expect(g.map((x) => [x.ejen, x.peranan, x.jumlah, x.ralat])).toEqual([["did:t3n:luar", "-", 1, 0], ["did:t3n:9f2e71", "siasat", 2, 1]]);

    mkdirSync(join(r.konfig, "agen"), { recursive: true });
    writeFileSync(join(r.konfig, "agen", "siasat.json"), JSON.stringify({ did: "did:t3n:9f2e71", kunci: tokenPalsu() }));
    const klien = new (class extends OlokKlien {
      override async log(): Promise<HasilLog> {
        return { entri: [tanpa(SEKARANG - 60_000, "did:t3n:9f2e71", "error")], terpotong: false };
      }
    })("/tiada", () => SEKARANG);
    const guna = JSON.parse((await lari(["guna", "--hari", "1", "--json"], r.env, { klien: () => klien })).keluar) as { peranan: string }[];
    expect(guna.map((x) => x.peranan)).toEqual(["siasat"]);
    const log = (await lari(["log", "--jam", "1"], r.env, { klien: () => klien })).keluar;
    expect(log.split("\n").filter((x) => x.includes("did:t3n:9f2e71")).map((x) => x.trim().split(/\s+/)[1])).toEqual(["siasat"]);
  });

  it("rejects a non-numeric window", async () => {
    expect((await lari(["guna", "--hari", "x"], r.env)).kod).toBe(2);
  });
});
