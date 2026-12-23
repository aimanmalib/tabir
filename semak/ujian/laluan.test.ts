// The public check beside the watcher (ADR-0029), and what a refusal by Terminal 3's per-minute limit costs a visitor.
import { readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { TabirRalat } from "../../cli/src/klien.ts";
import { JAWAPAN, MULA, Servis } from "./bantu.ts";

let s: Servis;
const buka = async (had = {}, laluan = {}) => {
  s = new Servis(had);
  Object.assign(s.k.semak.laluan, laluan);
  return s.buka();
};
afterEach(() => s.buang());

const tanda = (ms = s.kini) => {
  const { fail } = s.k.semak.laluan;
  writeFileSync(fail, "");
  utimesSync(fail, ms / 1000, ms / 1000);
};
const pelawat = (n: number) => ({ ip: `192.0.2.${n}` });
const had429 = async () => { throw new TabirRalat("ralat.t3", { mesej: "HTTP 429" }); };
const semakanHari = () => (JSON.parse(readFileSync(s.k.semak.hari_fail, "utf8")) as { semakan: number }).semakan;

describe("while the watcher runs", () => {
  it("makes one check a minute and tells the next visitor how long to wait", async () => {
    await buka();
    const { jeda_ms } = s.k.semak.laluan;
    expect(jeda_ms).toBeGreaterThanOrEqual(60_000);
    tanda();
    expect((await s.tanya("a.example", pelawat(1))).status).toBe(200);
    s.kini += 10_000;
    const r = await s.tanya("b.example", pelawat(2));
    expect([r.status, r.isi.kod, r.cuba]).toEqual([503, "pengawal", String((jeda_ms - 10_000) / 1000)]);
    expect(s.dipanggil).toHaveLength(1);
    s.kini = MULA + jeda_ms;
    expect((await s.tanya("b.example", pelawat(2))).status).toBe(200);
    expect(s.dipanggil).toHaveLength(2);
  });

  it("keeps the short pause without a mark, and beside the mark of a dead run", async () => {
    await buka();
    tanda(MULA - s.k.semak.laluan.maks_ms - 1000);
    for (const n of [1, 2]) expect((await s.tanya("example.com", pelawat(n))).status).toBe(200);
    rmSync(s.k.semak.laluan.fail);
    expect((await s.tanya("example.com", pelawat(3))).status).toBe(200);
  });

  it("counts the minutes before a run as part of it", async () => {
    await buka({}, { minit: [[43, 45]] });
    for (const [minit, kod] of [[41, undefined], [43, "pengawal"], [45, "pengawal"], [46, undefined]] as const) {
      s.kini = Date.UTC(2026, 11, 22, 12, minit, 0);
      await s.tanya("example.com", pelawat(1));
      s.kini += 20_000;
      expect((await s.tanya("example.com", pelawat(2))).isi.kod, String(minit)).toBe(kod);
      s.kini += 60_000;
    }
  });

  it("lets a waiting check go when a run begins and the wait becomes too long", async () => {
    await buka({ jeda_ms: 60 });
    await s.tanya("a.example", pelawat(1));
    const b = s.tanya("b.example", pelawat(2));
    while (s.diterima < 2) await new Promise((r) => setTimeout(r, 5));
    tanda();
    s.kini += 60;
    const r = await b;
    expect([r.status, r.isi.kod]).toEqual([503, "pengawal"]);
    expect(s.dipanggil).toHaveLength(1);
    expect(semakanHari()).toBe(1);
  });

  it("makes no check at all when laluan.jeda_ms is 0", async () => {
    await buka({}, { jeda_ms: 0 });
    tanda();
    const r = await s.tanya("example.com");
    expect([r.status, r.isi.kod, r.cuba]).toEqual([503, "pengawal", String(s.k.semak.laluan.cuba_ms / 1000)]);
    expect(s.dipanggil).toEqual([]);
  });
});

describe("a check Terminal 3 refused for its per-minute limit", () => {
  it("is not counted for the visitor or the day, and nothing more is sent for a minute", async () => {
    await buka({ sejam_pelawat: 1, sehari: 1 });
    s.jawab = had429;
    const r = await s.tanya("example.com");
    expect([r.status, r.isi.kod, r.cuba]).toEqual([503, "sibuk", "60"]);
    expect(semakanHari()).toBe(0);
    s.jawab = async () => JAWAPAN;
    s.kini += 20_000;
    expect((await s.tanya("example.com")).isi.kod).toBe("sibuk");
    expect(s.dipanggil).toHaveLength(1);
    s.kini += 40_000;
    expect((await s.tanya("example.com")).status).toBe(200);
    expect((await s.tanya("example.com")).isi.kod).toBe("had_hari");
  });
});
