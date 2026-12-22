// The watch's public side over real HTTP (ADR-0027): what a request leaves on disk, who can read it back, the limits,
// and that neither the key nor the domain reaches a log line. The engine's side is cli/ujian/pantau.test.ts.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { muatKamus } from "../../cli/src/bahasa.ts";
import type { HasilPantau } from "../../cli/src/pantau-stor.ts";
import { idKunci, StorPantau } from "../../cli/src/pantau-stor.ts";
import { KEPALA_UJIAN, LALUAN_PANTAU } from "../src/pelayan.ts";
import { tandaUjian } from "../src/ujian.ts";
import { MULA, Servis } from "./bantu.ts";

let s: Servis;
const buka = async () => (s = await new Servis().buka());
afterEach(() => s.buang());

async function pantau(badan: object, o: { ip?: string; tanda?: string } = {}) {
  const r = await fetch(s.url(LALUAN_PANTAU), {
    method: "POST", body: JSON.stringify(badan),
    headers: { "Content-Type": "application/json", "X-Forwarded-For": o.ip ?? "192.0.2.10", ...(o.tanda ? { [KEPALA_UJIAN]: o.tanda } : {}) },
  });
  return { status: r.status, simpan: r.headers.get("cache-control"), cuba: r.headers.get("retry-after"), isi: (await r.json()) as Record<string, unknown> };
}
const minta = async (domain = "example.com", o = {}) => (await pantau({ tindakan: "minta", domain }, o)).isi.kunci as string;
const dalam = (jenis: string) => {
  const d = join(s.k.pantau.folder, jenis);
  return existsSync(d) ? readdirSync(d) : [];
};
const HASIL: HasilPantau = {
  status: "ok", masa: "2026-12-22T12:12:00.000Z", semakan: { wujud: true, pertanyaan: 7, gagal: [] }, asas: { wujud: "ada" },
  perubahan: [{ masa: "2026-12-22T12:12:00.000Z", bahagian: ["alamat"] }], seterusnya: "2026-12-22T13:12:00.000Z", tamat: "2027-01-21T12:10:00.000Z",
};

describe("asking for a watch", () => {
  it("leaves one request the engine accepts, named by the key's hash, and calls nothing", async () => {
    await buka();
    const r = await pantau({ tindakan: "minta", domain: "Shop.Example.com" });
    expect([r.status, r.simpan]).toEqual([200, "no-store"]);
    expect(Object.keys(r.isi)).toEqual(["kunci"]);
    expect(r.isi.kunci).toMatch(/^[0-9a-f]{32}$/);
    const id = idKunci(r.isi.kunci as string);
    expect(dalam("permintaan")).toEqual([`${id}.json`]);
    expect(new StorPantau(s.k.pantau).permintaan(id)).toEqual({ id, domain: "shop.example.com", masa: new Date(MULA).toISOString(), sumber: "awam" });
    const f = join(s.k.pantau.folder, "permintaan", `${id}.json`);
    expect(statSync(f).mode & 0o777).toBe(0o600);
    expect(readFileSync(f, "utf8")).not.toContain(r.isi.kunci as string);
    expect(s.dipanggil).toEqual([]);
    // Only the shared folder is touched: the host's register and key folders do not exist in the container.
    for (const d of [s.k.pantau.state, s.k.pantau.kunci_folder]) expect(existsSync(d)).toBe(false);
  });

  it.each(["localhost", "192.0.2.1", "../../t3", null])("refuses %j and stores nothing", async (domain) => {
    await buka();
    const r = await pantau({ tindakan: "minta", domain });
    expect([r.status, r.isi.kod]).toEqual([400, "nama"]);
    expect(dalam("permintaan")).toEqual([]);
  });

  it("marks our own test, and refuses a wrong mark instead of counting it as a visitor", async () => {
    await buka();
    const token = readFileSync(s.k.semak.token_fail, "utf8").trim();
    const kunci = await minta("example.com", { tanda: tandaUjian(token, "example.com", MULA + 60_000) });
    expect(new StorPantau(s.k.pantau).permintaan(idKunci(kunci))?.sumber).toBe("ujian");
    expect((await pantau({ tindakan: "minta", domain: "example.com" }, { tanda: "salah" })).status).toBe(403);
    expect(dalam("permintaan")).toHaveLength(1);
  });

  it("stops an address at its daily limit, also after a stop and a restart, until the next UTC day", async () => {
    await buka();
    const had = s.k.pantau.had_ip_sehari;
    for (let i = 0; i < had; i++) await pantau({ tindakan: "henti", kunci: await minta() });
    expect(dalam("permintaan")).toEqual([]);
    await s.tutup();
    await s.buka();
    const r = await pantau({ tindakan: "minta", domain: "example.com", bahasa: "ms" });
    expect([r.status, r.isi.kod]).toEqual([429, "pantau_had"]);
    expect(Number(r.cuba)).toBeGreaterThan(0);
    expect(r.isi.mesej).toBe(muatKamus("ms")["servis.pantau_had"]!.replace("{sehari}", String(had)));
    expect(await minta("example.com", { ip: "192.0.2.11" })).toMatch(/^[0-9a-f]{32}$/);
    s.kini += 86_400_000;
    expect(await minta()).toMatch(/^[0-9a-f]{32}$/);
  });

  it("refuses past the ceiling of domains, and takes one again when a place opens", async () => {
    await buka();
    s.k.pantau.siling_domain = 2;
    const satu = await minta("a.example.com", { ip: "192.0.2.1" });
    await minta("b.example.com", { ip: "192.0.2.2" });
    const r = await pantau({ tindakan: "minta", domain: "c.example.com" }, { ip: "192.0.2.3" });
    expect([r.status, r.isi.kod]).toEqual([503, "pantau_penuh"]);
    await pantau({ tindakan: "henti", kunci: satu });
    expect(await minta("c.example.com", { ip: "192.0.2.3" })).toMatch(/^[0-9a-f]{32}$/);
  });

  it("takes no request while switched off by config or by the stop file; reading and stopping still work", async () => {
    await buka();
    const kunci = await minta();
    s.k.pantau.aktif = false;
    expect((await pantau({ tindakan: "minta", domain: "example.com" })).isi.kod).toBe("pantau_tutup");
    s.k.pantau.aktif = true;
    writeFileSync(s.k.pantau.henti_fail, "");
    expect((await pantau({ tindakan: "minta", domain: "example.com" })).status).toBe(503);
    expect((await pantau({ tindakan: "baca", kunci })).isi).toMatchObject({ domain: "example.com", dijeda: true, hasil: null });
    expect((await pantau({ tindakan: "henti", kunci })).status).toBe(200);
  });
});

describe("the page key", () => {
  it("opens its own watch, without the engine's comparison values", async () => {
    await buka();
    const kunci = await minta();
    expect((await pantau({ tindakan: "baca", kunci })).isi).toEqual({ domain: "example.com", diminta: new Date(MULA).toISOString(), dijeda: false, hasil: null });
    new StorPantau(s.k.pantau).tulisHasil(idKunci(kunci), HASIL);
    const r = await pantau({ tindakan: "baca", kunci });
    expect(r.isi.hasil).toEqual({ ...HASIL, asas: undefined });
    expect(r.isi.hasil).not.toHaveProperty("asas");
  });

  it("gives one and the same 404 for a wrong key, a stopped watch, an id and anything that is not a key", async () => {
    await buka();
    const kunci = await minta();
    const dihenti = await minta();
    await pantau({ tindakan: "henti", kunci: dihenti });
    const jawapan = new Set<string>();
    for (const x of ["0".repeat(32), dihenti, idKunci(kunci), kunci.toUpperCase() + "0", "../permintaan", 7, null, { a: 1 }]) {
      for (const tindakan of ["baca", "henti"]) {
        const r = await pantau({ tindakan, kunci: x });
        jawapan.add(JSON.stringify([r.status, r.isi]));
      }
    }
    expect([...jawapan]).toEqual([JSON.stringify([404, { kod: "pantau_tiada", mesej: muatKamus("en")["servis.pantau_tiada"] }])]);
    expect(dalam("permintaan")).toHaveLength(1);
  });

  it("stops at once: domain and result gone, and a mark left for the engine to drop the agent's key", async () => {
    await buka();
    const kunci = await minta();
    const id = idKunci(kunci);
    new StorPantau(s.k.pantau).tulisHasil(id, HASIL);
    expect((await pantau({ tindakan: "henti", kunci })).isi).toEqual({ henti: true });
    expect([dalam("permintaan"), dalam("hasil"), dalam("henti")]).toEqual([[], [], [id]]);
    expect((await pantau({ tindakan: "baca", kunci })).status).toBe(404);
  });
});

it("logs the action only: no key, no id, no domain, no address", async () => {
  await buka();
  const kunci = await minta("shop.example.com");
  await pantau({ tindakan: "baca", kunci });
  await pantau({ tindakan: "baca", kunci: "shop.example.com" });
  await pantau({ tindakan: "henti", kunci });
  await pantau({ tindakan: "shop.example.com" });
  expect(s.log.map((b) => (JSON.parse(b) as { hasil: string }).hasil)).toEqual(["pantau_minta", "pantau_baca", "pantau_tiada", "pantau_henti", "bentuk"]);
  const semua = s.log.join("\n");
  for (const x of [kunci, idKunci(kunci), "example.com", "192.0.2"]) expect(semua).not.toContain(x);
});

it("takes POST only, and fails closed when the shared folder is not a folder", async () => {
  await buka();
  expect((await fetch(s.url(LALUAN_PANTAU))).status).toBe(405);
  mkdirSync(s.k.pantau.folder, { recursive: true });
  writeFileSync(join(s.k.pantau.folder, "permintaan"), "");
  const r = await pantau({ tindakan: "minta", domain: "example.com" });
  expect([r.status, r.isi.kod]).toEqual([503, "gagal"]);
});
