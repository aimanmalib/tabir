// `tabir semak`: setup creates one contract, one agent with one grant to the
// DNS host, funds it once and leaves the main contract's maps alone; a check
// from the CLI is always logged as ours. Terminal 3 is a mock here.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SemakInput, SemakRespons } from "../src/klien.ts";
import { OlokKlien } from "../src/olok.ts";
import type { Geran, PenyediaT3 } from "../src/sedia.ts";
import { lari, rumahSementara, tokenPalsu, type Rumah } from "./bantu.ts";

const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const PENYEWA = did("a");
const AWAM = did("c");
const KUNCI = tokenPalsu();

class Penyedia implements PenyediaT3 {
  panggilan: string[] = [];
  geranDitulis: Geran[][] = [];
  danaGagal = false;
  async penyewaDid() { return PENYEWA; }
  async orgSaya(): Promise<string[]> { throw new Error("not used"); }
  async ciptaOrg(): Promise<string> { throw new Error("not used"); }
  async daftarKontrak(tail: string, versi: string) { this.panggilan.push(`daftar:${tail}@${versi}`); return { id: 77 }; }
  async sediaPeta(tail: string): Promise<"dikemas"> { this.panggilan.push(`peta:${tail}`); return "dikemas"; }
  async ciptaAgen(_org: string, nama: string) { this.panggilan.push(`agen:${nama}`); return { did: AWAM, kunci: KUNCI, key_id: "k1" }; }
  async danaAgen(d: string, kredit: number) {
    if (this.danaGagal) throw new Error("transfer refused");
    this.panggilan.push(`dana:${d}:${kredit}`);
  }
  async geran(baris: Geran[]) { this.geranDitulis.push(baris); }
  async bakiPenyewa() { return 0; }
}

class Perakam extends OlokKlien {
  input: SemakInput[] = [];
  override async semakDomain(input: SemakInput): Promise<SemakRespons> {
    this.input.push(input);
    return super.semakDomain(input);
  }
}

let r: Rumah;
beforeEach(() => {
  r = rumahSementara();
  const wasm = join(r.akar, "semak.wasm");
  writeFileSync(wasm, "\0asm");
  writeFileSync(join(r.konfig, "tabir.json"), JSON.stringify({ semak: { wasm, dana: 900, hos: ["dns.example.net"] } }));
  writeFileSync(join(r.konfig, "t3.json"), JSON.stringify({
    penyewa_did: PENYEWA, org_did: did("b"), kontrak: { nama: "tabir-cf", versi: "0.1.0", id: 42 }, peta: { secrets: 42 },
  }));
});
afterEach(() => r.buang());

const sedia = (p: PenyediaT3) => lari(["semak", "sedia"], { ...r.env, TABIR_OLOK: "" }, { penyedia: () => p, klien: () => new OlokKlien() });
const rekod = () => JSON.parse(readFileSync(join(r.konfig, "t3.json"), "utf8")) as Record<string, unknown>;

describe("tabir semak sedia", () => {
  it("registers the contract and creates one funded agent with one grant to the DNS host", async () => {
    const p = new Penyedia();
    const k = await sedia(p);
    expect(k.ralat).toBe("");
    expect(p.panggilan).toEqual(["daftar:tabir-semak@0.1.0", "agen:tabir-awam", `dana:${AWAM}:900`]);
    expect(p.geranDitulis).toEqual([[{
      grantee: AWAM, contract_id: `z:${"a".repeat(40)}:tabir-semak`, function: "semak-domain", scopes: [], allowed_hosts: ["dns.example.net"],
    }]]);
    expect(readFileSync(join(r.state, "did-awam.txt"), "utf8")).toBe(`${AWAM}\n`);
    expect(statSync(join(r.konfig, "agen", "awam.json")).mode & 0o777).toBe(0o600);
    expect(JSON.stringify(rekod()) + k.keluar).not.toContain(KUNCI);
  });

  it("keeps the main contract's record and maps as they were", async () => {
    const p = new Penyedia();
    await sedia(p);
    expect(p.panggilan.filter((x) => x.startsWith("peta:"))).toEqual([]);
    expect(rekod()).toMatchObject({ kontrak: { nama: "tabir-cf", id: 42 }, peta: { secrets: 42 }, semak: { kontrak: { nama: "tabir-semak", id: 77 }, dana: 900 } });
  });

  it("only renews the grant on a second run, and never funds twice", async () => {
    await sedia(new Penyedia());
    const p = new Penyedia();
    expect((await sedia(p)).kod).toBe(0);
    expect(p.panggilan).toEqual([]);
    expect(p.geranDitulis).toHaveLength(1);
  });

  it("funds an agent whose first transfer failed, without creating another", async () => {
    const gagal = new Penyedia();
    gagal.danaGagal = true;
    expect((await sedia(gagal)).kod).toBe(1);
    const p = new Penyedia();
    await sedia(p);
    expect(p.panggilan).toEqual([`dana:${AWAM}:900`]);
  });

  it("needs the organisation that init sets up, and changes nothing without it", async () => {
    writeFileSync(join(r.konfig, "t3.json"), "{}");
    const p = new Penyedia();
    const k = await sedia(p);
    expect(k.kod).toBe(1);
    expect(k.ralat).toContain("init --t3");
    expect(p.panggilan).toEqual([]);
    expect(existsSync(join(r.state, "did-awam.txt"))).toBe(false);
  });
});

describe("tabir semak <domain>", () => {
  const semak = (domain: string, tambahan: string[] = [], env = {}) => {
    const klien = new Perakam();
    return lari(["semak", domain, ...tambahan], { ...r.env, ...env }, { klien: () => klien }).then((k) => ({ ...k, klien }));
  };

  it("logs our own checks as tests, never as visitors", async () => {
    const { klien } = await semak("shop.example.test");
    expect(klien.input).toEqual([{ domain: "shop.example.test", sumber: "ujian" }]);
  });

  it("prints every part in words, in both languages", async () => {
    const en = await semak("shop.example.test");
    expect(en.keluar).toMatch(/Addresses\s+192\.0\.2\.7/);
    expect(en.keluar).toMatch(/Mail servers\s+the domain says it takes no mail/);
    expect(en.keluar).toMatch(/DMARC\s+reject, from the parent domain/);
    expect(en.keluar).toMatch(/CAA\s+ca\.example\.net/);
    const ms = await semak("shop.example.test", [], { TABIR_BAHASA: "ms" });
    expect(ms.keluar).toMatch(/DMARC\s+reject, dari domain induk/);
    for (const k of [en, ms]) expect(k.keluar).not.toMatch(/semak\.|undefined/);
  });

  it("says a name does not exist instead of printing an empty table", async () => {
    expect((await semak("nothing.example.test")).keluar).toBe("This domain does not exist in public DNS.");
    expect(JSON.parse((await semak("nothing.example.test", ["--json"])).keluar)).toMatchObject({ wujud: false });
  });
});

describe("defaults", () => {
  const baca = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  const lalai = JSON.parse(baca("cli/lalai.json")).semak as { hos: string[]; aktif: boolean; dana: number; kontrak: { versi: string } };

  it("grant exactly the host the contract is built to ask, at the version in its manifest", () => {
    const hos = /DOH_BASE: &str = "https:\/\/([a-z0-9.-]+)\//.exec(baca("kontrak-semak/src/dns.rs"))?.[1];
    expect(lalai.hos).toEqual([hos]);
    expect(baca("kontrak-semak/Cargo.toml")).toContain(`version = "${lalai.kontrak.versi}"`);
  });

  it("send no credits and show no form until the owner turns them on", () => {
    expect(lalai).toMatchObject({ aktif: false, dana: 0 });
  });
});

describe("tabir operator", () => {
  it("refuses the public-check agent as an outside operator", async () => {
    mkdirSync(join(r.konfig, "agen"), { recursive: true });
    writeFileSync(join(r.konfig, "agen", "awam.json"), JSON.stringify({ did: AWAM, kunci: KUNCI }));
    const k = await lari(["operator", "tambah", AWAM, "--permintaan", "https://example.test/1", "--cuba"], r.env);
    expect(k.kod).toBe(2);
  });
});
