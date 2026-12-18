// The watcher's agent runs out of credit mid-run: a top-up from the tenant and a retry, at most pengawal.isi_maks times, never below henti_baki.
import { afterEach, describe, expect, it } from "vitest";
import { Dunia, JAM } from "./bantu.ts";

const DANA = { amaran_baki: 0, henti_baki: 1000, isi: 200 };

let d: Dunia;
afterEach(() => d?.buang());

describe("watcher tops up its own agent", () => {
  it("tops up once with dana.isi and finishes the run", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(5000);
    d.kreditEjen = 2;
    const l = await d.lari();
    expect(l.status).toBe("asas");
    expect(d.diisi).toEqual([200]);
    expect(l.isi).toEqual({ jumlah: 200, perlu: 0.25, kali: 1 });
    expect(d.tidur).toContain(10_000);
  });

  it("does not pause after a run that topped up, even if the retry was still refused", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(5000);
    d.kreditEjen = 0;
    d.kreditSelepasIsi = 0;
    expect((await d.lari()).status).toBe("gagal");
    d.kreditSelepasIsi = 1000;
    const l = await d.lari();
    expect(l.sebab).not.toBe("kredit_ejen");
    expect(d.diisi).toEqual([200, 200]);
  });

  it("tops up again when one top-up does not cover the run, and finishes it", async () => {
    // Count the reads a full pass makes, then let each top-up pay for a bit more than half of them.
    const ukur = new Dunia({ dana: DANA });
    ukur.bakiPenyewa(5000);
    expect((await ukur.lari()).status).toBe("asas");
    const n = ukur.panggilan;
    ukur.buang();
    expect(n).toBeGreaterThan(3);
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(5000);
    d.kreditEjen = 1;
    d.kreditSelepasIsi = Math.ceil(n / 2);
    const l = await d.lari();
    expect(l.status).toBe("asas");
    expect(d.diisi).toEqual([200, 200]);
    expect(l.isi).toMatchObject({ jumlah: 400, kali: 2 });
  });

  it("stops at pengawal.isi_maks top-ups and fails the run", async () => {
    d = new Dunia({ dana: DANA, pengawal: { isi_maks: 2 } });
    d.bakiPenyewa(50_000);
    d.kreditEjen = 0;
    d.kreditSelepasIsi = 1;
    const l = await d.lari();
    expect(l.status).toBe("gagal");
    expect(d.diisi).toEqual([200, 200]);
    expect(l.isi).toMatchObject({ jumlah: 400, kali: 2 });
  });

  it("counts this run's earlier top-ups against henti_baki", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(1500);
    d.kreditEjen = 0;
    d.kreditSelepasIsi = 1;
    const l = await d.lari();
    expect(l.status).toBe("gagal");
    // 1500 - 200 - 200 = 1100 stays above 1000; a third would leave 900.
    expect(d.diisi).toEqual([200, 200]);
  });

  it("fails the run when the agent runs out again after the only allowed top-up", async () => {
    d = new Dunia({ dana: DANA, pengawal: { isi_maks: 1 } });
    d.bakiPenyewa(5000);
    d.kreditEjen = 1;
    d.kreditSelepasIsi = 1;
    const l = await d.lari();
    expect(l.status).toBe("gagal");
    expect(l.sebab).toContain("pengawal");
    expect(d.diisi).toEqual([200]);
  });

  it("does not top up when that would take the tenant below henti_baki", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(1100);
    d.kreditEjen = 0;
    const l = await d.lari();
    expect(l.status).toBe("gagal");
    expect(d.diisi).toEqual([]);
    expect(l.isi).toBeUndefined();
  });

  it("does not top up when the tenant balance could not be read", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(null);
    d.kreditEjen = 0;
    expect((await d.lari()).status).toBe("gagal");
    expect(d.diisi).toEqual([]);
  });

  it("leaves the agent alone when pengawal.isi_sendiri is off", async () => {
    d = new Dunia({ dana: DANA, pengawal: { isi_sendiri: false } });
    d.bakiPenyewa(5000);
    d.kreditEjen = 0;
    expect((await d.lari()).status).toBe("gagal");
    expect(d.diisi).toEqual([]);
  });

  it("pauses with no call after a dry run until the tenant balance goes up, warning once a day", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(1100);
    d.kreditEjen = 0;
    expect((await d.lari()).status).toBe("gagal");
    const panggilan = d.panggilan;
    const tunggu = () => d.amaran.filter((a) => a.tahap === "warn" && a.mesej.includes("1100"));
    const l = await d.lari();
    expect(l).toMatchObject({ status: "dilangkau", sebab: "kredit_ejen" });
    expect(d.panggilan).toBe(panggilan);
    await d.lari();
    expect(tunggu()).toHaveLength(1);
    d.kini += 24 * JAM;
    await d.lari();
    expect(tunggu()).toHaveLength(2);
    d.bakiPenyewa(5000);
    expect((await d.lari()).status).toBe("asas");
    expect(d.diisi).toEqual([200]);
    // A good run clears the pause: a later dip to the same balance runs normally.
    d.bakiPenyewa(1100);
    expect((await d.lari()).sebab).not.toBe("kredit_ejen");
  });
});
