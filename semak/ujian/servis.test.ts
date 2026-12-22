// The service over real HTTP with a fake Terminal 3 client.
import { chmodSync, existsSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { muatKamus } from "../../cli/src/bahasa.ts";
import { KontrakRalat, KreditRalat, TabirRalat } from "../../cli/src/klien.ts";
import { tandaUjian } from "../src/ujian.ts";
import { JAM, JAWAPAN, MULA, Servis } from "./bantu.ts";

let s: Servis;
const buka = async (had = {}) => (s = await new Servis(had).buka());
afterEach(() => s.buang());

const baca = (fail: string) => JSON.parse(readFileSync(fail, "utf8")) as Record<string, unknown>;
const pelawat = () => (existsSync(s.k.semak.pelawat_fail) ? baca(s.k.semak.pelawat_fail) : {});
const token = () => readFileSync(s.k.semak.token_fail, "utf8").trim();
const tunggu = async (syarat: () => boolean) => {
  for (let i = 0; i < 1500 && !syarat(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(syarat()).toBe(true);
};

describe("answers", () => {
  it("sends one call for one name and returns what the contract found, without the audit labels", async () => {
    await buka();
    const r = await s.tanya("Shop.Example.com");
    expect(r.status).toBe(200);
    const semakan = { ...JAWAPAN };
    delete semakan.custom;
    expect(r.isi).toEqual({ masa: "2026-12-22T12:10:00.000Z", semakan });
    expect(s.dipanggil).toEqual([{ domain: "shop.example.com", sumber: "awam" }]);
  });

  it.each(["localhost", "192.0.2.1", "https://example.com/", "", null])("refuses %j with 400 and no call", async (d) => {
    await buka();
    const r = await s.tanya(d);
    expect([r.status, r.isi.kod]).toEqual([400, "nama"]);
    expect(s.dipanggil).toEqual([]);
  });

  it("answers a refusal in the language asked for", async () => {
    await buka();
    expect((await s.tanya("localhost")).isi.mesej).toBe(muatKamus("en")["servis.nama"]);
    expect((await s.tanya("localhost", { bahasa: "ms" })).isi.mesej).toBe(muatKamus("ms")["servis.nama"]);
  });

  it("takes POST with a small JSON body and nothing else", async () => {
    await buka();
    const j = { "Content-Type": "application/json" };
    const get = await fetch(s.url());
    expect([get.status, get.headers.get("allow")]).toEqual([405, "POST"]);
    expect((await fetch(s.url(), { method: "OPTIONS" })).status).toBe(405);
    expect((await fetch(s.url(), { method: "POST", body: "domain=example.com" })).status).toBe(400);
    expect((await fetch(s.url(), { method: "POST", headers: j, body: "[1]" })).status).toBe(400);
    expect((await fetch(s.url(), { method: "POST", headers: j, body: "{" })).status).toBe(400);
    const besar = JSON.stringify({ domain: "example.com", x: "y".repeat(s.k.semak.servis.had_bait) });
    expect((await fetch(s.url(), { method: "POST", headers: j, body: besar })).status).toBe(400);
    expect((await fetch(s.url("/lain"))).status).toBe(404);
    expect((await fetch(s.url("/sihat"))).status).toBe(200);
    expect(s.dipanggil).toEqual([]);
  });
});

describe("limits", () => {
  it("stops a visitor at the hourly limit, not the next visitor, and lets them back an hour later", async () => {
    await buka({ sejam_pelawat: 2 });
    for (let i = 0; i < 2; i++) expect((await s.tanya("example.com")).status).toBe(200);
    s.kini += JAM / 2;
    const r = await s.tanya("example.com");
    expect([r.status, r.isi.kod, r.cuba]).toEqual([429, "had_jam", String(JAM / 2 / 1000)]);
    expect(s.dipanggil).toHaveLength(2);
    expect((await s.tanya("example.com", { ip: "192.0.2.11" })).status).toBe(200);
    s.kini = MULA + JAM;
    expect((await s.tanya("example.com")).status).toBe(200);
  });

  it("stops everybody at the daily limit, also after a restart, until the next UTC day", async () => {
    await buka({ sehari: 2 });
    await s.tanya("example.com", { ip: "192.0.2.1" });
    await s.tanya("example.com", { ip: "192.0.2.2" });
    await s.tutup();
    await s.buka();
    const r = await s.tanya("example.com", { ip: "192.0.2.3" });
    expect([r.status, r.isi.kod]).toEqual([429, "had_hari"]);
    expect(s.dipanggil).toHaveLength(2);
    s.kini = Date.UTC(2026, 11, 23, 0, 10);
    expect((await s.tanya("example.com", { ip: "192.0.2.3" })).status).toBe(200);
  });

  it("counts a failed call against the day, because it may have been paid for", async () => {
    await buka({ sehari: 1 });
    s.jawab = async () => { throw new Error("socket hang up"); };
    expect((await s.tanya("example.com")).isi.kod).toBe("gagal");
    expect((await s.tanya("example.com")).isi.kod).toBe("had_hari");
  });

  it("makes no call when the count cannot be stored", async () => {
    await buka();
    const f = dirname(s.k.semak.hari_fail);
    rmSync(f, { recursive: true });
    writeFileSync(f, "not a folder");
    expect((await s.tanya("example.com")).status).toBe(503);
    expect(s.dipanggil).toEqual([]);
  });

  it("runs one at a time with the pause between starts, and refuses a wait longer than masa_ms", async () => {
    await buka({ jeda_ms: 1000, masa_ms: 1500 });
    let selesai!: () => void;
    s.jawab = () => new Promise((r) => { selesai = () => r(JAWAPAN); });
    s.k.semak.had.masa_ms = 60_000; // a's own call must not time out on a busy machine
    const a = s.tanya("a.example", { ip: "192.0.2.1" });
    await tunggu(() => s.dipanggil.length === 1);
    expect((await s.tanya("a2.example", { ip: "192.0.2.1" })).isi.kod).toBe("sedang");
    // Two more at once: there is room for one to wait (1 s), and the other would wait 2 s.
    s.k.semak.had.masa_ms = 1500;
    const lain = [s.tanya("b.example", { ip: "192.0.2.2" }), s.tanya("c.example", { ip: "192.0.2.3" })];
    const dahulu = await Promise.race(lain);
    expect([dahulu.status, dahulu.isi.kod, dahulu.cuba]).toEqual([503, "sibuk", "2"]);
    expect(s.dipanggil).toHaveLength(1);
    s.k.semak.had.masa_ms = 60_000;
    selesai();
    expect((await a).status).toBe(200);
    expect(s.dipanggil).toHaveLength(1); // the slot is free, but the clock has not moved: the pause still holds
    s.kini += 1000;
    await tunggu(() => s.dipanggil.length === 2);
    selesai();
    expect((await Promise.all(lain)).map((r) => r.status).sort()).toEqual([200, 503]);
  });

  it("gives up on a call that hangs and frees the slot", async () => {
    await buka({ masa_ms: 40 });
    s.jawab = () => new Promise(() => {});
    expect((await s.tanya("example.com")).isi.kod).toBe("lambat");
    s.jawab = async () => JAWAPAN;
    expect((await s.tanya("example.com")).status).toBe(200);
  });

  it("never sends the check of a visitor who left the queue", async () => {
    await buka({ jeda_ms: 60 });
    await s.tanya("a.example", { ip: "192.0.2.1" });
    const pergi = new AbortController();
    const b = s.tanya("b.example", { ip: "192.0.2.2", isyarat: pergi.signal }).catch(() => "left");
    await tunggu(() => s.diterima === 2);
    pergi.abort();
    expect(await b).toBe("left");
    await tunggu(() => s.ditinggal === 1); // the client knows before the service does
    s.kini += 60;
    await tunggu(() => s.log.length === 2);
    expect(s.dipanggil).toHaveLength(1);
    expect(s.log[1]).toContain('"pergi"');
  });
});

describe("stops", () => {
  it("makes no call while the off switch exists", async () => {
    await buka();
    writeFileSync(s.k.semak.henti_fail, "");
    const r = await s.tanya("example.com");
    expect([r.status, r.isi.kod]).toEqual([503, "henti"]);
    expect(s.dipanggil).toEqual([]);
    rmSync(s.k.semak.henti_fail);
    expect((await s.tanya("example.com")).status).toBe(200);
  });

  it("gives way while the watcher's mark is fresh, and ignores the mark of a dead run", async () => {
    await buka();
    const { fail, maks_ms, cuba_ms } = s.k.semak.laluan;
    const cap = (ms: number) => { writeFileSync(fail, ""); utimesSync(fail, ms / 1000, ms / 1000); };
    cap(MULA - maks_ms + 1000);
    const r = await s.tanya("example.com");
    expect([r.status, r.isi.kod, r.cuba]).toEqual([503, "pengawal", String(cuba_ms / 1000)]);
    expect(s.dipanggil).toEqual([]);
    cap(MULA - maks_ms - 1000);
    expect((await s.tanya("example.com")).status).toBe(200);
  });

  it("keeps the minutes before a watcher run clear", async () => {
    await buka();
    s.k.semak.laluan.minit = [[43, 45]];
    for (const [minit, kod] of [[42, undefined], [43, "pengawal"], [45, "pengawal"], [46, undefined]] as const) {
      s.kini = Date.UTC(2026, 11, 22, 12, minit, 30);
      expect((await s.tanya("example.com")).isi.kod, String(minit)).toBe(kod);
    }
  });

  it.each([
    ["kredit", new KreditRalat("awam", 10000, 12)],
    ["sibuk", new TabirRalat("ralat.t3", { mesej: "HTTP 429 for secret.example.com" })],
    ["sibuk", new KontrakRalat("fuel_per_minute: secret.example.com")],
    ["nama", new KontrakRalat("bad_domain")],
    ["dns", new KontrakRalat("dns_failed: 2")],
    ["gagal", new TabirRalat("ralat.dinafikan_t3", { mesej: "denied secret.example.com" })],
    ["gagal", new Error("secret.example.com exploded")],
  ])("explains %s in plain words and passes nothing on from the error", async (kod, ralat) => {
    await buka();
    s.jawab = async () => { throw ralat; };
    const r = await s.tanya("secret.example.com");
    expect(r.isi.kod).toBe(kod);
    expect(r.status).toBe(kod === "nama" ? 400 : 503);
    expect(r.isi.mesej).not.toMatch(/^servis\.|\{/);
    expect(JSON.stringify(r.isi) + s.log.join("")).not.toContain("secret");
  });
});

describe("counts", () => {
  it("counts a visitor once a day, and ours never", async () => {
    await buka();
    await s.tanya("a.example", { ip: "192.0.2.1" });
    await s.tanya("b.example", { ip: "192.0.2.1" });
    await s.tanya("a.example", { ip: "192.0.2.2" });
    const r = await s.tanya("a.example", { ip: "192.0.2.3", token: token() });
    expect(r.status).toBe(200);
    expect(s.dipanggil.map((i) => i.sumber)).toEqual(["awam", "awam", "awam", "ujian"]);
    expect(pelawat()).toEqual({ "2026-12-22": 2 });
    await s.tutup();
    await s.buka();
    await s.tanya("a.example", { ip: "192.0.2.1" });
    expect(pelawat()).toEqual({ "2026-12-22": 2 });
    s.kini += 24 * JAM;
    await s.tanya("a.example", { ip: "192.0.2.1" });
    expect(pelawat()).toEqual({ "2026-12-22": 2, "2026-12-23": 1 });
  });

  it("does not count a visitor whose check failed", async () => {
    await buka();
    s.jawab = async () => { throw new KontrakRalat("upstream_error"); };
    await s.tanya("a.example");
    expect(pelawat()).toEqual({});
  });

  it("refuses a wrong test token instead of counting it as a visitor", async () => {
    await buka();
    const r = await s.tanya("example.com", { token: "x" });
    expect([r.status, r.isi.kod]).toEqual([403, "token"]);
    expect(s.dipanggil).toEqual([]);
  });

  it("takes a signed mark as ours, for its own domain and until its time only", async () => {
    await buka();
    const had = s.k.semak.servis.ujian_ms;
    const cuba = async (domain: string, tanda: string) => (await s.tanya(domain, { token: tanda })).status;
    const baik = tandaUjian(token(), "example.com", s.kini + had);
    expect(await cuba("other.example", baik)).toBe(403);
    expect(await cuba("example.com", tandaUjian("x", "example.com", s.kini + had))).toBe(403);
    expect(await cuba("example.com", tandaUjian(token(), "example.com", s.kini + had + 1))).toBe(403);
    expect(s.dipanggil).toEqual([]);
    expect(await cuba("Example.com", baik)).toBe(200);
    s.kini += had;
    expect(await cuba("example.com", baik)).toBe(403);
    expect(s.dipanggil).toEqual([{ domain: "example.com", sumber: "ujian" }]);
    expect(pelawat()).toEqual({});
  });

  it("does not let the body choose how a check is counted", async () => {
    await buka();
    await fetch(s.url(), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domain: "example.com", sumber: "ujian" }),
    });
    expect(s.dipanggil).toEqual([{ domain: "example.com", sumber: "awam" }]);
  });

  it("keeps no domain and no address in any file or log line, and drops the hashes with the day", async () => {
    await buka();
    await s.tanya("secret.example.com", { ip: "192.0.2.77" });
    await s.tanya("localhost", { ip: "192.0.2.77" });
    const folder = dirname(s.k.semak.hari_fail);
    const semua = readdirSync(folder).map((f) => readFileSync(join(folder, f), "utf8")).join("") + s.log.join("");
    expect(s.log).toHaveLength(2);
    expect(semua).not.toMatch(/secret|example|localhost|192\.0\.2/);
    for (const f of [s.k.semak.hari_fail, s.k.semak.token_fail]) expect(statSync(f).mode & 0o777).toBe(0o600);
    const semalam = baca(s.k.semak.hari_fail);
    s.kini += 24 * JAM;
    await s.tanya("example.com", { ip: "192.0.2.77" });
    const kini = baca(s.k.semak.hari_fail);
    expect(kini.garam).not.toBe(semalam.garam);
    expect(kini.pelawat).toHaveLength(1);
    expect(kini.pelawat).not.toEqual(semalam.pelawat);
  });

  it("refuses to start on a count it cannot read", async () => {
    await buka();
    await s.tutup();
    writeFileSync(s.k.semak.hari_fail, "{");
    chmodSync(s.k.semak.hari_fail, 0o600);
    await expect(s.buka()).rejects.toThrow();
  });
});
