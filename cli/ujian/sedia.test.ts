import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OlokKlien } from "../src/olok.ts";
import type { Geran, PenyediaT3 } from "../src/sedia.ts";
import { lari, rumahSementara, type Rumah } from "./bantu.ts";

const PENYEWA = "did:t3n:" + "a".repeat(40);
const ORG = "did:t3n:" + "b".repeat(40);

class PenyediaPalsu implements PenyediaT3 {
  panggilan: string[] = [];
  geranTerakhir: Geran[] = [];
  org: string[] = [];
  daftarSudah = false;
  private n = 0;
  async penyewaDid() { this.panggilan.push("penyewa"); return PENYEWA; }
  async orgSaya() { this.panggilan.push("orgSaya"); return this.org; }
  async ciptaOrg() { this.panggilan.push("ciptaOrg"); this.org = [ORG]; return ORG; }
  async daftarKontrak() {
    this.panggilan.push("daftar");
    if (this.daftarSudah) return {};
    this.daftarSudah = true;
    return { id: 42 };
  }
  async sediaPeta(tail: string) { this.panggilan.push(`peta:${tail}`); return "dicipta" as const; }
  async ciptaAgen(_org: string, nama: string) {
    this.panggilan.push(`agen:${nama}`);
    this.n += 1;
    return { did: `did:t3n:${String(this.n).repeat(40)}`, kunci: `kunci-rahsia-${this.n}`, key_id: `k${this.n}` };
  }
  async danaAgen(did: string, kredit: number) { this.panggilan.push(`dana:${kredit}`); }
  async geran(baris: Geran[]) { this.panggilan.push("geran"); this.geranTerakhir = baris; }
  async bakiPenyewa() { return 19000; }
}

let r: Rumah;
let wasm: string;
beforeEach(() => {
  r = rumahSementara();
  wasm = join(r.akar, "tabir_cf.wasm");
  writeFileSync(wasm, "\0asm");
  writeFileSync(join(r.konfig, "tabir.json"), JSON.stringify({ akaun: ["utama"], dana: { isi: 30 }, t3: { wasm } }));
});
afterEach(() => r.buang());

const jalankan = (p: PenyediaT3, tambahan: string[] = []) =>
  lari(["init", "--t3", "--json", ...tambahan], { ...r.env, TABIR_OLOK: "" }, { penyedia: () => p, klien: () => new OlokKlien() });

describe("tabir init --t3", () => {
  it("creates the org, contract, maps and four funded agents with 0600 key files", async () => {
    const p = new PenyediaPalsu();
    const k = await jalankan(p);
    expect(k.ralat).toBe("");
    expect(k.kod).toBe(0);
    expect(p.panggilan.filter((x) => x === "ciptaOrg")).toHaveLength(1);
    expect(p.panggilan).toContain("peta:secrets");
    expect(p.panggilan).toContain("peta:dasar");
    expect(p.panggilan.filter((x) => x.startsWith("agen:"))).toEqual(
      ["agen:tabir-pengawal", "agen:tabir-siasat", "agen:tabir-interaktif", "agen:tabir-deploy"],
    );
    expect(p.panggilan.filter((x) => x === "dana:30")).toHaveLength(4);
    for (const nama of ["pengawal", "siasat", "interaktif", "deploy"]) {
      const fail = join(r.konfig, "agen", `${nama}.json`);
      expect(statSync(fail).mode & 0o777).toBe(0o600);
      expect(JSON.parse(readFileSync(fail, "utf8")).kunci).toMatch(/^kunci-rahsia-/);
    }
    const rekod = JSON.parse(readFileSync(join(r.konfig, "t3.json"), "utf8"));
    expect(rekod).toMatchObject({ penyewa_did: PENYEWA, org_did: ORG, kontrak: { nama: "tabir-cf", id: 42 } });
    expect(JSON.stringify(rekod)).not.toMatch(/kunci-rahsia/);
    expect(k.keluar).not.toMatch(/kunci-rahsia/);
  });

  it("grants read to every agent, on api.cloudflare.com only, and no purge without a purge token", async () => {
    const p = new PenyediaPalsu();
    await jalankan(p);
    const kontrak = `z:${"a".repeat(40)}:tabir-cf`;
    expect(p.geranTerakhir).toHaveLength(4);
    for (const g of p.geranTerakhir) {
      expect(g).toMatchObject({ contract_id: kontrak, function: "cf-baca", scopes: [], allowed_hosts: ["api.cloudflare.com"] });
    }
  });

  it("adds the purge grant for deploy alone once a purge token hash exists", async () => {
    writeFileSync(join(r.konfig, "cincangan.json"), JSON.stringify({ cf_purge_utama: { sha256: "0".repeat(64), masa: "x" } }));
    const p = new PenyediaPalsu();
    await jalankan(p);
    const purge = p.geranTerakhir.filter((g) => g.function === "cf-purge-url");
    const deploy = JSON.parse(readFileSync(join(r.konfig, "agen", "deploy.json"), "utf8")).did;
    expect(purge.map((g) => g.grantee)).toEqual([deploy]);
  });

  it("creates nothing new on a second run and still rewrites the grants", async () => {
    const p = new PenyediaPalsu();
    await jalankan(p);
    p.panggilan = [];
    const k = await jalankan(p);
    expect(k.kod).toBe(0);
    expect(p.panggilan).toEqual(["penyewa", "geran"]);
    expect(p.geranTerakhir).toHaveLength(4);
  });

  it("reuses an organisation the tenant already administers", async () => {
    const p = new PenyediaPalsu();
    p.org = [ORG];
    await jalankan(p);
    expect(p.panggilan).not.toContain("ciptaOrg");
  });

  it("stops when the configured tenant DID is not the session's", async () => {
    writeFileSync(join(r.konfig, "tabir.json"), JSON.stringify({ penyewa: { did: "did:t3n:" + "c".repeat(40) }, t3: { wasm } }));
    const p = new PenyediaPalsu();
    const k = await jalankan(p);
    expect(k.kod).toBe(1);
    expect(p.panggilan).toEqual(["penyewa"]);
  });

  it("refuses to run against the offline mock", async () => {
    const k = await lari(["init", "--t3"], r.env);
    expect(k.kod).toBe(2);
  });
});

describe("tabir dana --agen", () => {
  it("tops up the named agent without reading balances", async () => {
    class Perakam extends OlokKlien {
      diisi: [string, number][] = [];
      override async baki(): Promise<never> { throw new Error("must not read balances"); }
      override async isiDana(agen: string, jumlah: number): Promise<void> { this.diisi.push([agen, jumlah]); }
    }
    const klien = new Perakam();
    const k = await lari(["dana", "--agen", "pengawal"], r.env, { klien: () => klien });
    expect(k.kod).toBe(0);
    expect(klien.diisi).toEqual([["pengawal", 30]]);
  });
});
