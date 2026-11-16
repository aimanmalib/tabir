import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OlokKlien } from "../src/olok.ts";
import { lari, rumahSementara, type Rumah } from "./bantu.ts";

let r: Rumah;
beforeEach(() => { r = rumahSementara({ akaun: ["utama"], dana: { ambang: 100, isi: 250 } }); });
afterEach(() => r.buang());

class Perakam extends OlokKlien {
  diisi: [string, number][] = [];
  override async isiDana(agen: string, jumlah: number): Promise<void> {
    this.diisi.push([agen, jumlah]);
  }
}

describe("tabir dana", () => {
  it("tops up only agents below the configured threshold", async () => {
    const klien = new Perakam();
    const k = await lari(["dana", "--json"], r.env, { klien: () => klien });
    expect(k.kod).toBe(0);
    const bawah = (JSON.parse(k.keluar).agen as { agen: string; baki: number }[]).filter((a) => a.baki < 100);
    expect(bawah.length).toBeGreaterThan(0);
    expect(klien.diisi).toEqual(bawah.map((a) => [a.agen, 250]));
  });

  it("moves nothing with --cuba", async () => {
    const klien = new Perakam();
    await lari(["dana", "--cuba"], r.env, { klien: () => klien });
    expect(klien.diisi).toEqual([]);
  });
});

describe("tabir init", () => {
  it("creates private folders and an example config once", async () => {
    const env = { ...r.env, TABIR_KONFIG_DIR: join(r.akar, "baru") };
    expect((await lari(["init"], env)).kod).toBe(0);
    const fail = join(r.akar, "baru", "tabir.json");
    expect(existsSync(fail)).toBe(true);
    expect(statSync(join(r.akar, "baru")).mode & 0o777).toBe(0o700);
    expect(statSync(join(r.akar, "baru", "agen")).mode & 0o777).toBe(0o700);
    expect(statSync(fail).mode & 0o777).toBe(0o600);
    const contoh = JSON.parse(readFileSync(fail, "utf8"));
    expect(contoh.rangkaian).toBe("testnet");
    expect((await lari(["init"], env)).keluar).toContain("already exists");
  });
});
