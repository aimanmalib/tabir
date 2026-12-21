// `tabir operator`: an outside operator is added and funded only on a written request,
// never twice, never one of our own DIDs, within the configured limits, and the
// record holds no secret. Terminal 3 is a mock here; no real call is made.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OlokKlien } from "../src/olok.ts";
import { sambungOperator, type SesiOrg } from "../src/t3n.ts";
import { lari, rumahSementara, tokenPalsu, type Rumah } from "./bantu.ts";

const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const ORG = did("0");
const PENYEWA = did("1");
const EJEN = did("2");
const LUAR = did("a");
const PERMINTAAN = "https://example.test/issues/1";

let r: Rumah;
beforeEach(() => {
  r = rumahSementara({ operator: { kredit: 300, had_kredit: 1000, had_bilangan: 2 }, dana: { henti_baki: 500 } });
  writeFileSync(join(r.konfig, "t3.json"), JSON.stringify({ penyewa_did: PENYEWA, org_did: ORG }));
  mkdirSync(join(r.konfig, "agen"), { recursive: true });
  // A fake agent file: the key value is made at test time and only its presence matters.
  writeFileSync(join(r.konfig, "agen", "pengawal.json"), JSON.stringify({ did: EJEN, kunci: tokenPalsu() }));
});
afterEach(() => r.buang());

class Perakam extends OlokKlien {
  panggilan: [string, number, string][] = [];
  bakiTenant = 10_000;
  override async bakiPenyewa(): Promise<number> {
    return this.bakiTenant;
  }
  override async tambahOperator(d: string, kredit: number, nota: string): Promise<{ seq_no: number }> {
    this.panggilan.push([d, kredit, nota]);
    return { seq_no: 41 + this.panggilan.length };
  }
}

const rekod = () => {
  const f = join(r.state, "operator.jsonl");
  return existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").map((x) => JSON.parse(x) as Record<string, unknown>) : [];
};

describe("tabir operator tambah", () => {
  it("funds a valid outside DID once, with the configured credits and note, and records it", async () => {
    const klien = new Perakam();
    const k = await lari(["operator", "tambah", LUAR.toUpperCase().replace("DID:T3N:", "did:t3n:"), "--permintaan", PERMINTAAN], r.env, { klien: () => klien });
    expect(k.ralat).toBe("");
    expect(k.kod).toBe(0);
    expect(klien.panggilan).toEqual([[LUAR, 300, "tabir operator"]]);
    expect(rekod()).toEqual([{ did: LUAR, masa: "2026-11-16T12:00:00.000Z", kredit: 300, permintaan: PERMINTAAN, seq_no: 42 }]);
  });

  it("keeps only DID, time, credits, request and sequence in the record", async () => {
    await lari(["operator", "tambah", LUAR, "--permintaan", PERMINTAAN, "--kredit", "50"], r.env, { klien: () => new Perakam() });
    const [baris] = rekod();
    expect(Object.keys(baris ?? {}).sort()).toEqual(["did", "kredit", "masa", "permintaan", "seq_no"]);
    expect(JSON.stringify(baris)).not.toMatch(/kunci|token|key/i);
  });

  it.each([
    ["tenant", PENYEWA], ["organisation", ORG], ["agent", EJEN],
  ])("refuses our own %s DID before any call", async (_n, sendiri) => {
    const klien = new Perakam();
    const k = await lari(["operator", "tambah", sendiri, "--permintaan", PERMINTAAN], r.env, { klien: () => klien });
    expect(k.kod).toBe(2);
    expect(k.ralat).toContain("our own");
    expect(klien.panggilan).toEqual([]);
  });

  it("refuses a run with no written request", async () => {
    const klien = new Perakam();
    const k = await lari(["operator", "tambah", LUAR], r.env, { klien: () => klien });
    expect(k.kod).toBe(2);
    expect(k.ralat).toContain("--permintaan is required");
    expect(klien.panggilan).toEqual([]);
  });

  it("refuses a request that carries spaces or a token-shaped value", async () => {
    for (const p of ["see my message", `https://example.test/?t=${tokenPalsu()}`]) {
      const klien = new Perakam();
      const k = await lari(["operator", "tambah", LUAR, "--permintaan", p], r.env, { klien: () => klien });
      expect(k.kod).toBe(2);
      expect(klien.panggilan).toEqual([]);
    }
  });

  it.each(["did:t3n:abc", "did:key:" + "a".repeat(40), "a".repeat(40)])("refuses the malformed DID %s", async (salah) => {
    const klien = new Perakam();
    const k = await lari(["operator", "tambah", salah, "--permintaan", PERMINTAAN], r.env, { klien: () => klien });
    expect(k.kod).toBe(2);
    expect(klien.panggilan).toEqual([]);
  });

  it("funds each DID once, and stops at the operator limit", async () => {
    const klien = new Perakam();
    const tambah = (d: string) => lari(["operator", "tambah", d, "--permintaan", PERMINTAAN], r.env, { klien: () => klien });
    expect((await tambah(LUAR)).kod).toBe(0);
    const ulang = await tambah(LUAR);
    expect(ulang.kod).toBe(2);
    expect(ulang.ralat).toContain("already recorded");
    expect((await tambah(did("b"))).kod).toBe(0);
    const penuh = await tambah(did("c"));
    expect(penuh.kod).toBe(2);
    expect(penuh.ralat).toContain("operator.had_bilangan");
    expect(klien.panggilan.map((p) => p[0])).toEqual([LUAR, did("b")]);
  });

  it("refuses more credits than one operator may get", async () => {
    const klien = new Perakam();
    const k = await lari(["operator", "tambah", LUAR, "--permintaan", PERMINTAAN, "--kredit", "1001"], r.env, { klien: () => klien });
    expect(k.kod).toBe(2);
    expect(k.ralat).toContain("operator.had_kredit");
    expect(klien.panggilan).toEqual([]);
  });

  it("does not take the tenant below the watcher's floor", async () => {
    const klien = new Perakam();
    klien.bakiTenant = 700;
    const k = await lari(["operator", "tambah", LUAR, "--permintaan", PERMINTAAN], r.env, { klien: () => klien });
    expect(k.kod).toBe(1);
    expect(k.ralat).toContain("dana.henti_baki");
    expect(klien.panggilan).toEqual([]);
    expect(rekod()).toEqual([]);
  });

  it("makes no call and writes nothing with --cuba", async () => {
    const klien = new Perakam();
    const k = await lari(["operator", "tambah", LUAR, "--permintaan", PERMINTAAN, "--cuba", "--json"], r.env, { klien: () => klien });
    expect(k.kod).toBe(0);
    expect(JSON.parse(k.keluar)).toMatchObject({ cuba: true, kredit: 300 });
    expect(klien.panggilan).toEqual([]);
    expect(rekod()).toEqual([]);
  });

  it("lists recorded operators", async () => {
    await lari(["operator", "tambah", LUAR, "--permintaan", PERMINTAAN], r.env, { klien: () => new Perakam() });
    const k = await lari(["operator", "senarai", "--json"], r.env);
    expect((JSON.parse(k.keluar) as { did: string }[]).map((x) => x.did)).toEqual([LUAR]);
  });
});

describe("sambungOperator (SDK calls)", () => {
  it("adds the member first, then funds from the org's balance with the note", async () => {
    const urutan: unknown[] = [];
    const sesi: SesiOrg = {
      addOrganisationMember: async (o, u) => { urutan.push(["ahli", o, u]); },
      fundAgent: async (a, n, p) => { urutan.push(["dana", a, n, p]); return { seqNo: 7 }; },
    };
    expect(await sambungOperator(sesi, ORG, LUAR, 2_000_000, "tabir operator")).toEqual({ seq_no: 7 });
    expect(urutan).toEqual([["ahli", ORG, LUAR], ["dana", LUAR, 2_000_000, { note: "tabir operator", fromOrg: ORG }]]);
  });

  it("does not fund when adding the member fails", async () => {
    let dibiayai = false;
    const sesi: SesiOrg = {
      addOrganisationMember: async () => { throw new Error("not admin"); },
      fundAgent: async () => { dibiayai = true; return { seqNo: 1 }; },
    };
    await expect(sambungOperator(sesi, ORG, LUAR, 1, "n")).rejects.toThrow("not admin");
    expect(dibiayai).toBe(false);
  });
});
