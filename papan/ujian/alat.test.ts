// The tool frame under the hero: real `tabir cf dns` output from the watcher's newest run with the zone, record names
// and values hidden, plus the run's call on the Terminal 3 log. No completed run = no frame.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Aktiviti } from "../../cli/src/klien.ts";
import { bacaAlat, kumpulAlat } from "../src/alat.ts";
import { janaKeluaran } from "../src/jana.ts";
import { PapanBocor } from "../src/kawal.ts";
import { kumpul, type Sumber } from "../src/model.ts";

const CONTOH = new URL("../../contoh/papan-sumber.json", import.meta.url);
const ZON = "kedai-rahsia.example";
const IP = "198.51.100.7";
const DID = "did:t3n:" + "a".repeat(40);
const RUN = { id: "2026-12-21T12:45:07.785Z", mula: "2026-12-21T12:45:07.785Z", tamat: "2026-12-21T12:53:51.737Z", status: "ok" };
const rekod = (nama: string, jenis = "A", proxied = true) => ({ id: nama + jenis, nama, jenis, kandungan: IP, proxied, ttl: 1 });
const asas = (zon: string, dikemas: string, r: unknown[]) => ({ zon_id: "z".repeat(32), zon, akaun: "utama", dikemas, rekod: r });
const log = (seq_no: number, iso: string, actor = DID): Aktiviti =>
  ({ seq_no, timestamp_ms: Date.parse(iso), actor, contract: "c", function: "cf-baca", outcome: "success" });

let tmp: string[] = [];
afterEach(() => {
  for (const d of tmp) rmSync(d, { recursive: true, force: true });
  tmp = [];
});

function state(fail: Record<string, unknown>): string {
  const d = mkdtempSync(join(tmpdir(), "tabir-alat-"));
  tmp.push(d);
  mkdirSync(join(d, "asas"));
  for (const [n, isi] of Object.entries(fail)) writeFileSync(join(d, "asas", n), JSON.stringify(isi));
  return d;
}

const ENTRI = [
  log(10, "2026-12-21T12:40:00Z"), // before the run
  log(11, "2026-12-21T12:46:00Z"),
  log(13, "2026-12-21T12:53:50Z"),
  log(14, "2026-12-21T12:53:51Z", "did:t3n:" + "b".repeat(40)), // another agent
  log(20, "2026-12-21T13:10:00Z"), // after the run
];

function sumberPenuh(): Sumber {
  const d = state({
    "a.json": asas(ZON, RUN.id, [rekod(ZON), rekod(`www.${ZON}`), rekod(`mail.${ZON}`, "MX", false), rekod(ZON, "TXT", false),
      rekod(`api.${ZON}`), rekod(`shop.${ZON}`, "CNAME")]),
    "b.json": asas("lain.example", "2026-12-20T00:00:00Z", [rekod("lain.example")]),
  });
  return { ...(JSON.parse(readFileSync(CONTOH, "utf8")) as Sumber), alat: bacaAlat(d, [RUN], ENTRI, DID) };
}

const KONFIG = { papan: { hari: 14, pautan_repo: "https://github.com/example/tabir", alat_baris: 4 } };

describe("tool frame", () => {
  it("reads the newest run's widest baseline and the watcher's calls inside that run", () => {
    const d = state({
      "a.json": asas(ZON, RUN.id, [rekod(ZON), rekod(`www.${ZON}`)]),
      "b.json": asas("kecil.example", RUN.id, [rekod("kecil.example")]),
      "c.json": asas("lama.example", "2026-12-20T00:00:00Z", [rekod("lama.example"), rekod("x.lama.example"), rekod("y.lama.example")]),
    });
    const s = bacaAlat(d, [{ ...RUN, id: "older", tamat: "2026-12-20T00:10:00Z" }, RUN], ENTRI, DID)!;
    expect(s.zon).toBe(ZON);
    expect(s.rekod.map((r) => r.apeks)).toEqual([true, false]);
    expect(s.log).toEqual({ seq_no: 13, masa: "2026-12-21T12:53:50Z", fungsi: "cf-baca", keputusan: "success" });
    expect(s.panggilan).toBe(2);
    // Record values are never read into the sources.
    expect(JSON.stringify(s)).not.toContain(IP);
  });

  it("has no frame without a completed run, a baseline from it, or the watcher's DID", () => {
    const d = state({ "a.json": asas(ZON, RUN.id, [rekod(ZON)]) });
    expect(bacaAlat(d, null, ENTRI, DID)).toBeNull();
    expect(bacaAlat(d, [{ ...RUN, status: "gagal" }], ENTRI, DID)).toBeNull();
    expect(bacaAlat(d, [{ ...RUN, id: "other" }], ENTRI, DID)).toBeNull();
    expect(bacaAlat(d, [RUN], ENTRI, undefined)).toBeNull();
    expect(kumpulAlat(null, 4)).toBeNull();
    const halaman = janaKeluaran({ ...(JSON.parse(readFileSync(CONTOH, "utf8")) as Sumber), alat: null }, KONFIG);
    for (const h of halaman.filter((f) => f.fail.endsWith("index.html"))) expect(String(h.isi)).not.toContain(`class="bahagian bingkai-alat"`);
  });

  it("publishes types, flags and TTLs only, capped by papan.alat_baris", () => {
    const s = sumberPenuh();
    const data = kumpul(s, 14, undefined, undefined, 4);
    expect(data.alat).toMatchObject({ jumlah: 6, lebih: 2, panggilan: 2, masa: "2026-12-21T12:53:51Z" });
    expect(data.alat!.rekod).toHaveLength(4);
    expect(Object.keys(data.alat!.rekod[0]!).sort()).toEqual(["apeks", "jenis", "proxied", "ttl"]);
    expect(kumpul(s, 14, undefined, undefined, 10).alat!.lebih).toBe(0);
  });

  it("shows the frame in both languages with the zone, names and values hidden", () => {
    const fail = janaKeluaran(sumberPenuh(), KONFIG);
    const isi = (n: string) => String(fail.find((f) => f.fail === n)!.isi);
    const [en, ms, data] = [isi("index.html"), isi("ms/index.html"), isi("data.json")];
    expect(en).toContain("tabir cf dns example-zone");
    expect(ms).toContain("tabir cf dns example-zone");
    expect(en).toContain("One read, as the agent sees it");
    expect(ms).toContain("Satu bacaan, seperti ejen melihatnya");
    expect(en).toContain("seq 13  2026-12-21 12:53:50Z  cf-baca  success");
    expect(en).toContain("… 2 more records");
    expect(ms).toContain("… 2 rekod lagi");
    for (const teks of [en, ms, data]) {
      expect(teks.toLowerCase()).not.toContain("kedai-rahsia");
      expect(teks).not.toContain(IP);
      for (const label of ["www.", "mail.", "api.", "shop."]) expect(teks).not.toContain(label + "kedai");
    }
  });

  it("refuses to build when a zone name would reach the published frame", () => {
    const s = sumberPenuh();
    // A sabotaged frame source: the zone name in a published field must stop the build, not ship.
    s.alat!.rekod[0]!.jenis = ZON;
    expect(() => janaKeluaran(s, KONFIG)).toThrow(PapanBocor);
  });
});
