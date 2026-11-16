import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OlokKlien } from "../src/olok.ts";
import { sha256 } from "../src/rahsia.ts";
import { lari, rumahSementara, tokenPalsu, type Rumah } from "./bantu.ts";

let r: Rumah;
beforeEach(() => { r = rumahSementara(); });
afterEach(() => r.buang());

function semuaFail(d: string): string[] {
  return readdirSync(d, { withFileTypes: true }).flatMap((x) =>
    x.isDirectory() ? semuaFail(join(d, x.name)) : [join(d, x.name)]);
}

class Perakam extends OlokKlien {
  dimeterai: { nama: string; nilai: string }[] = [];
  override async meteraiRahsia(nama: string, nilai: string): Promise<void> {
    this.dimeterai.push({ nama, nilai });
  }
}

describe("tabir rahsia meterai", () => {
  it("sends the value to the secrets map and keeps only its SHA-256 on disk", async () => {
    const token = tokenPalsu();
    const klien = new Perakam();
    const k = await lari(["rahsia", "meterai", "utama"], r.env, { bacaRahsia: async () => token, klien: () => klien });
    expect(k.kod).toBe(0);
    expect(klien.dimeterai).toEqual([{ nama: "cf_utama", nilai: token }]);
    const c = JSON.parse(readFileSync(join(r.konfig, "cincangan.json"), "utf8"));
    expect(c.cf_utama.sha256).toBe(sha256(token));
    expect(statSync(join(r.konfig, "cincangan.json")).mode & 0o777).toBe(0o600);
    for (const f of semuaFail(r.akar)) expect(readFileSync(f, "utf8"), f).not.toContain(token);
    expect(k.keluar + k.ralat).not.toContain(token);
  });

  it("uses the cf_purge_ prefix with --purge", async () => {
    const klien = new Perakam();
    await lari(["rahsia", "meterai", "utama", "--purge"], r.env, { bacaRahsia: async () => tokenPalsu(), klien: () => klien });
    expect(klien.dimeterai[0]?.nama).toBe("cf_purge_utama");
  });

  it("refuses values that are not token-shaped and records nothing", async () => {
    const k = await lari(["rahsia", "meterai", "utama"], r.env, { bacaRahsia: async () => "not a token" });
    expect(k.kod).toBe(2);
    expect(semuaFail(r.konfig).some((f) => f.endsWith("cincangan.json"))).toBe(false);
    expect((await lari(["rahsia", "meterai", "Bad-Label"], r.env)).kod).toBe(2);
  });

  it("reads the value from stdin, not argv or env, when run as a program", () => {
    const token = tokenPalsu();
    const bin = fileURLToPath(new URL("../bin/tabir.mjs", import.meta.url));
    const p = spawnSync(process.execPath, [bin, "rahsia", "meterai", "utama"], {
      input: `${token}\n`, env: { ...r.env, PATH: process.env.PATH ?? "" }, encoding: "utf8",
    });
    expect(p.status, p.stderr).toBe(0);
    expect(p.stdout + p.stderr).not.toContain(token);
    for (const f of semuaFail(r.akar)) expect(readFileSync(f, "utf8")).not.toContain(token);
  });
});

describe("tabir periksa-rahsia", () => {
  it("finds no match after sealing, and finds a planted copy (mutant)", async () => {
    const token = tokenPalsu();
    await lari(["rahsia", "meterai", "utama"], r.env, { bacaRahsia: async () => token });
    const bersih = await lari(["periksa-rahsia", "--json"], r.env);
    expect(bersih.kod).toBe(0);
    const h = JSON.parse(bersih.keluar);
    expect(h.cincangan).toBe(1);
    expect(h.padanan).toEqual([]);

    writeFileSync(join(r.state, "bocor.log"), `ok\nAuthorization: Bearer ${token}\n`);
    const kotor = await lari(["periksa-rahsia", "--json"], r.env);
    expect(kotor.kod).toBe(1);
    const p = JSON.parse(kotor.keluar).padanan;
    expect(p).toEqual([{ fail: join(r.state, "bocor.log"), baris: 2, nama: "cf_utama" }]);
    expect(kotor.keluar).not.toContain(token);
  });

  it("ignores token-shaped strings that are not a sealed token", async () => {
    writeFileSync(join(r.state, "lain.txt"), `${tokenPalsu()}\n`);
    const k = await lari(["periksa-rahsia", "--json"], r.env);
    expect(k.kod).toBe(0);
    expect(JSON.parse(k.keluar).calon).toBeGreaterThan(0);
  });
});
