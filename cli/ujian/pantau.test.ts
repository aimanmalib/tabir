// The domain watch engine (ADR-0026) against a fake Terminal 3: one thing a run, the ceilings, stops that forget, and
// request files treated as outside data. No test here opens a connection.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KreditRalat, TabirRalat, type SemakInput, type SemakRespons } from "../src/klien.ts";
import { muat, type Konfig } from "../src/konfig.ts";
import { idKunci, nilaiBahagian, tik, type KlienPantau } from "../src/pantau.ts";
import { bacaDidPantau, StorPantau, type HasilPantau, type SumberPantau } from "../src/pantau-stor.ts";
import type { Geran } from "../src/sedia.ts";
import { lari, rumahSementara, tokenPalsu, type Rumah } from "./bantu.ts";

const MINIT = 60_000;
const MULA = Date.UTC(2026, 10, 16, 12, 5, 0);
const did = (n: number) => `did:t3n:${n.toString(16).padStart(40, "0")}`;
const JAWAPAN: SemakRespons = {
  wujud: true, alamat: { ipv4: ["192.0.2.1", "192.0.2.2"], ipv6: [] }, mel: { status: "tiada" }, spf: { status: "ada", dasar: "fail" },
  dmarc: { status: "ada", dasar: "reject", naik: 0 }, caa: { status: "tiada" }, dnssec: "tiada", pertanyaan: 7, gagal: [],
  custom: { ejen_peranan: "awam" },
};

class Palsu implements KlienPantau {
  langkah: string[] = [];
  bacaan: { dengan: string; wakil: boolean; input: SemakInput }[] = [];
  geranDitulis: Geran[] = [];
  nama: string[] = [];
  bakiKini = 1_000_000;
  jawapan: SemakRespons = JAWAPAN;
  ralat: Partial<Record<"cipta" | "dana" | "izin" | "baca", Error>> = {};
  private buat(l: string, r?: Error) {
    this.langkah.push(l);
    if (r) throw r;
  }
  async ciptaAgen(_org: string, nama: string) {
    this.buat("cipta", this.ralat.cipta);
    this.nama.push(nama);
    return { did: did(this.nama.length), kunci: `kunci-${this.nama.length}`, key_id: "k" };
  }
  async danaAgen(_d: string, kredit: number) {
    this.buat(`dana:${kredit}`, this.ralat.dana);
    this.bakiKini -= kredit;
  }
  async izinHos() { this.buat("izin", this.ralat.izin); }
  async geran(b: Geran[]) { this.buat("geran"); this.geranDitulis.push(...b); }
  async bakiPenyewa() { return this.bakiKini; }
  private baca(dengan: string, wakil: boolean, input: SemakInput) {
    this.bacaan.push({ dengan, wakil, input });
    this.buat("baca", this.ralat.baca);
    return this.jawapan;
  }
  async semakSebagai(kunci: string, wakil: boolean, input: SemakInput) { return this.baca(kunci, wakil, input); }
  async semakDomain(input: SemakInput) { return this.baca("awam", true, input); }
}

let r: Rumah;
let k: Konfig;
let kini: number;
let t3: Palsu;
let stor: StorPantau;

beforeEach(() => {
  r = rumahSementara();
  writeFileSync(join(r.konfig, "t3.json"), JSON.stringify({ penyewa_did: did(0xa), org_did: did(0xb) }));
  k = muat(r.env);
  kini = MULA;
  t3 = new Palsu();
  stor = new StorPantau(k.pantau);
  stor.sedia();
});
afterEach(() => r.buang());

const jalan = () => tik({ k, klien: async () => t3, sekarang: () => kini });
/** Run once a minute for `n` minutes, as cron does. */
async function minit(n: number) {
  const h = [];
  for (let i = 0; i < n; i++, kini += MINIT) h.push((await jalan()).apa);
  return h;
}
let bil = 0;
function minta(domain = "example.com", sumber: SumberPantau = "awam"): string {
  const id = idKunci(`ujian-${++bil}`);
  stor.tulisPermintaan({ id, domain, masa: new Date(kini + bil).toISOString(), sumber });
  return id;
}
const hasil = (id: string) => JSON.parse(readFileSync(join(k.pantau.folder, "hasil", `${id}.json`), "utf8")) as HasilPantau;
const failMinta = (id: string) => join(k.pantau.folder, "permintaan", `${id}.json`);

describe("one request", () => {
  it("gets an agent of its own: created, funded, allowed one host, then read as itself", async () => {
    const id = minta();
    expect(await minit(1)).toEqual(["sedia"]);
    expect(t3.langkah).toEqual(["cipta", "dana:20000", "izin"]);
    expect(await minit(1)).toEqual(["baca"]);
    expect(t3.bacaan).toEqual([{ dengan: "kunci-1", wakil: false, input: { domain: "example.com", sumber: "awam" } }]);
    expect(hasil(id)).toMatchObject({ status: "ok", semakan: { wujud: true }, perubahan: [] });
    expect(hasil(id).semakan).not.toHaveProperty("custom");
    expect(bacaDidPantau(k.pantau.state)).toEqual([{ did: did(1), sumber: "awam", aktif: true, panggilan: 1 }]);
    expect(statSync(stor.failKunci(id)).mode & 0o777).toBe(0o600);
  });

  it("is read once an hour, not more", async () => {
    minta();
    const h = await minit(2 + 119);
    expect(h.filter((x) => x === "baca")).toHaveLength(2);
    expect(h.filter((x) => x !== "tiada" && x !== "pengawal")).toEqual(["sedia", "baca", "baca"]);
  });

  it("does not write back an answer whose visitor pressed Stop during the read", async () => {
    const id = minta();
    await minit(1);
    const asal = t3.semakSebagai.bind(t3);
    t3.semakSebagai = async (...x) => {
      stor.hentikan(id);
      return asal(...x);
    };
    expect(await minit(1)).toEqual(["baca"]);
    expect(existsSync(join(k.pantau.folder, "hasil", `${id}.json`))).toBe(false);
    await minit(1);
    expect(existsSync(stor.failKunci(id))).toBe(false);
  });

  it("does one thing a run, however much is waiting", async () => {
    for (let i = 0; i < 3; i++) minta();
    expect(await minit(7)).toEqual(["sedia", "sedia", "sedia", "baca", "baca", "baca", "tiada"]);
  });

  it("continues a setup that died part-way without a second agent or a second transfer", async () => {
    const id = minta();
    t3.ralat.izin = new Error("example.com secret text");
    const h = await jalan();
    expect(h).toEqual({ apa: "gagal", kod: "tidak_dijangka", tamat: 0 });
    t3.ralat = {};
    kini += MINIT;
    expect((await jalan()).apa).toBe("tiada");
    kini += k.pantau.cuba_minit * MINIT;
    expect((await jalan()).apa).toBe("sedia");
    expect(t3.langkah).toEqual(["cipta", "dana:20000", "izin", "izin"]);
    expect(stor.kunci(id)).toMatchObject({ dana: 20000, izin: true });
  });

  it("lists which parts changed, and takes neither order nor an unanswered question for a change", async () => {
    const id = minta();
    await minit(2);
    t3.jawapan = { ...JAWAPAN, alamat: { ipv4: ["192.0.2.2", "192.0.2.1"], ipv6: [] }, dnssec: "tidak_diketahui", gagal: ["dnssec"] };
    await minit(60);
    expect(t3.bacaan).toHaveLength(2);
    expect(hasil(id).perubahan).toEqual([]);
    t3.jawapan = { ...JAWAPAN, dmarc: { status: "tiada" }, dnssec: "ada" };
    await minit(60);
    expect(hasil(id).perubahan.map((p) => p.bahagian)).toEqual([["dmarc", "dnssec"]]);
    expect(nilaiBahagian({ wujud: false, pertanyaan: 1, gagal: [] })).toEqual({ wujud: "tiada" });
  });
});

describe("ceilings", () => {
  it("watches 40 domains at once and takes the next request when one ends", async () => {
    const id = Array.from({ length: 41 }, () => minta());
    const satu = (i: string) => ({
      id: i, sumber: "awam" as const, laluan: "A" as const, did: did(100), mula: new Date(MULA).toISOString(), tamat: new Date(MULA + 1440 * MINIT).toISOString(),
      dana: 0, isi: 0, panggilan: 1, sedia: true, seterusnya: MULA + 60 * MINIT,
    });
    stor.tulisDaftar({ aktif: id.slice(0, 40).map(satu), tamat: [] });
    expect(k.pantau.siling_domain).toBe(40);
    expect(await minit(2)).toEqual(["tiada", "tiada"]);
    expect(t3.langkah).toEqual([]);
    writeFileSync(join(k.pantau.folder, "henti", id[0]!), "");
    expect(await minit(2)).toEqual(["sedia", "baca"]);
    expect(stor.daftar().aktif).toHaveLength(40);
    expect(t3.nama).toHaveLength(1);
  });

  it("ends by itself after 30 days", async () => {
    const id = minta();
    await minit(2);
    kini = MULA + 30 * 1440 * MINIT - MINIT;
    await jalan();
    expect(stor.daftar().aktif).toHaveLength(1);
    kini += MINIT;
    expect((await jalan()).tamat).toBe(1);
    expect(existsSync(failMinta(id))).toBe(false);
    expect(stor.kunci(id)).toBeNull();
  });

  it("refills an agent that ran out, a minute later reads again, and stops asking after the last refill", async () => {
    const id = minta();
    k.pantau.isi_semula_maks = 1;
    await minit(1);
    t3.ralat.baca = new KreditRalat("pantau", 10_000, 9_000);
    expect(await minit(2)).toEqual(["isi", "gagal"]);
    expect(t3.langkah.filter((l) => l.startsWith("dana"))).toHaveLength(2);
    expect(hasil(id).status).toBe("habis");
    const sebelum = t3.langkah.length;
    await minit(130);
    expect(t3.langkah).toHaveLength(sebelum);
  });

  it("never takes the tenant under the floor the watcher stops at", async () => {
    minta();
    t3.bakiKini = k.dana.henti_baki + k.pantau.dana_kredit - 1;
    expect(await jalan()).toMatchObject({ apa: "gagal", kod: "pantau.baki_rendah" });
    expect(t3.langkah).toEqual([]);
  });
});

describe("giving way and switching off", () => {
  it("makes no call while the watcher runs or is about to, but still handles a stop", async () => {
    const a = minta();
    await minit(1);
    const tanda = k.semak.laluan.fail;
    mkdirSync(dirname(tanda), { recursive: true });
    writeFileSync(tanda, "x");
    utimesSync(tanda, kini / 1000, kini / 1000);
    minta();
    const sebelum = t3.langkah.length;
    expect((await jalan()).apa).toBe("pengawal");
    writeFileSync(join(k.pantau.folder, "henti", a), "");
    expect((await jalan()).tamat).toBe(1);
    expect(t3.langkah).toHaveLength(sebelum);
    // A mark from a run that died long ago is not obeyed; the minutes before a run are.
    kini += k.semak.laluan.maks_ms;
    kini = Date.UTC(2026, 10, 16, 13, 44, 0);
    expect((await jalan()).apa).toBe("pengawal");
    kini = Date.UTC(2026, 10, 16, 14, 1, 0);
    expect((await jalan()).apa).toBe("sedia");
  });

  it("does nothing new while the off switch exists or the config says so", async () => {
    minta();
    writeFileSync(k.pantau.henti_fail, "");
    expect((await jalan()).apa).toBe("mati");
    k.pantau.henti_fail += "-tiada";
    k.pantau.aktif = false;
    expect((await jalan()).apa).toBe("mati");
    expect(t3.langkah).toEqual([]);
  });

  it("forgets the domain, the result and the key on a stop, and keeps only the count", async () => {
    const id = minta("private.example.org");
    await minit(2);
    writeFileSync(join(k.pantau.folder, "henti", id), "");
    expect((await jalan()).tamat).toBe(1);
    expect([failMinta(id), join(k.pantau.folder, "hasil", `${id}.json`), stor.failKunci(id), join(k.pantau.folder, "henti", id)].filter((f) => existsSync(f))).toEqual([]);
    expect(stor.daftar()).toEqual({ aktif: [], tamat: [{ sumber: "awam", laluan: "A", did: did(1), panggilan: 1 }] });
    expect(bacaDidPantau(k.pantau.state)).toEqual([{ did: did(1), sumber: "awam", aktif: false, panggilan: 1 }]);
  });
});

describe("request files are outside data", () => {
  it("refuses and removes a bad id, a link, a large file, a bad name and a mismatched id, without a call", async () => {
    const dir = join(k.pantau.folder, "permintaan");
    const luar = join(r.akar, "luar.json");
    const id = (s: string) => idKunci(s);
    const isi = (i: string, x: object = {}) => JSON.stringify({ id: i, domain: "example.com", masa: "2026-11-16T12:00:00Z", sumber: "awam", ...x });
    writeFileSync(luar, isi(id("pautan")));
    symlinkSync(luar, join(dir, `${id("pautan")}.json`));
    writeFileSync(join(dir, "bukan-id.json"), isi("bukan-id"));
    writeFileSync(join(dir, `${id("besar")}.json`), isi(id("besar"), { x: "a".repeat(2000) }));
    for (const [n, domain] of Object.entries({ url: "https://example.com/a", titik: "../../etc", dalaman: "db.internal", besarHuruf: "Example.com", nombor: 7 })) {
      writeFileSync(join(dir, `${id(n)}.json`), isi(id(n), { domain }));
    }
    writeFileSync(join(dir, `${id("lain")}.json`), isi(id("bukan-aku")));
    writeFileSync(join(dir, `${id("sumber")}.json`), isi(id("sumber"), { sumber: "pengawal" }));
    writeFileSync(join(dir, `${id("rosak")}.json`), "{");
    writeFileSync(join(dir, ".sedang-ditulis.tmp"), "{");
    expect((await jalan()).apa).toBe("tiada");
    expect(readdirSync(dir)).toEqual([".sedang-ditulis.tmp"]);
    expect(existsSync(luar)).toBe(true);
    expect(t3.langkah).toEqual([]);
  });

  it("ends a watch whose request was swapped for a link, and does not follow a linked results folder", async () => {
    const id = minta();
    await minit(1);
    stor.lupakan(id);
    symlinkSync(join(r.konfig, "t3.json"), failMinta(id));
    expect((await jalan()).tamat).toBe(1);
    expect(existsSync(join(r.konfig, "t3.json"))).toBe(true);
    const palsu = join(r.akar, "palsu");
    mkdirSync(palsu);
    symlinkSync(palsu, join(palsu, "hasil"));
    k.pantau.folder = palsu;
    await expect(jalan()).rejects.toThrow("not a folder");
  });
});

describe("route B", () => {
  it("gives the first requests a tenant grant and lets the public agent read for the rest", async () => {
    k.pantau.laluan = "B";
    k.pantau.geran_maks = 1;
    minta();
    minta();
    expect(await minit(4)).toEqual(["sedia", "sedia", "baca", "baca"]);
    expect(t3.geranDitulis).toMatchObject([{ grantee: did(1), function: "semak-domain", scopes: [], allowed_hosts: k.semak.hos }]);
    expect(t3.bacaan.map((b) => [b.dengan, b.wakil])).toEqual([["kunci-1", true], ["awam", true]]);
    expect(bacaDidPantau(k.pantau.state)).toHaveLength(1);
    expect(readFileSync(join(k.pantau.state, "awam.jsonl"), "utf8").trim().split("\n")).toHaveLength(1);
  });
});

describe("the domain stays in the request file", () => {
  it("is in no agent name, register, count, message or error", async () => {
    minta("very-private.example.org");
    await minit(2);
    t3.ralat.baca = new TabirRalat("ralat.t3", { mesej: "very-private.example.org refused" });
    kini += 60 * MINIT;
    const c = await lari(["pantau", "tik"], r.env, { pantau: () => t3, sekarang: () => kini });
    expect(c.kod).toBe(1);
    const s = await lari(["pantau", "senarai"], r.env);
    const semua = [c.keluar, c.ralat, s.keluar, ...t3.nama, ...readdirSync(k.pantau.state).map((f) => readFileSync(join(k.pantau.state, f), "utf8"))];
    expect(semua.join("\n")).not.toContain("very-private");
    expect(s.keluar).toContain(did(1));
  });
});

describe("tabir pantau minta", () => {
  it("only makes test requests, which take the agent prepared for tests", async () => {
    expect((await lari(["pantau", "minta", "example.com"], r.env)).kod).toBe(2);
    expect((await lari(["pantau", "minta", "10.0.0.1", "--ujian"], r.env)).kod).toBe(2);
    stor.tulisKunci("ujian", { did: did(0xc), kunci: tokenPalsu(), key_id: "k", dana: 20000, izin: true });
    const { kod, keluar } = await lari(["pantau", "minta", "example.com", "--ujian", "--json"], r.env);
    expect(kod).toBe(0);
    const id = idKunci((JSON.parse(keluar) as { kunci: string }).kunci);
    expect(stor.permintaan(id)).toMatchObject({ domain: "example.com", sumber: "ujian" });
    expect((await jalan()).apa).toBe("sedia");
    expect(t3.langkah).toEqual([]);
    expect(bacaDidPantau(k.pantau.state)).toEqual([{ did: did(0xc), sumber: "ujian", aktif: true, panggilan: 0 }]);
  });

  it("gives the test agent back when a test ends, so the next test makes no second agent and did.json has one row", async () => {
    const simpanan = { did: did(0xc), kunci: tokenPalsu(), key_id: "k", dana: 20000, izin: true as const };
    stor.tulisKunci("ujian", simpanan);
    const satu = minta("example.com", "ujian");
    await minit(2);
    stor.hentikan(satu);
    await minit(1);
    expect(stor.kunci(satu)).toBeNull();
    expect(stor.kunci("ujian")).toEqual(simpanan);
    minta("example.org", "ujian");
    await minit(2);
    expect(t3.langkah).toEqual(["baca", "baca"]);
    expect(bacaDidPantau(k.pantau.state)).toEqual([{ did: did(0xc), sumber: "ujian", aktif: true, panggilan: 2 }]);
  });
});
