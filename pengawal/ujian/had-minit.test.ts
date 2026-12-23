// Terminal 3's per-minute limit in the middle of a watcher run: wait, read once more, and no further (ADR-0029).
import { afterEach, describe, expect, it } from "vitest";
import { kenaHadMinit } from "../../cli/src/had-minit.ts";
import { KontrakRalat, KreditRalat, TabirRalat } from "../../cli/src/klien.ts";
import { muat } from "../../cli/src/konfig.ts";
import { Dunia } from "./bantu.ts";

let d: Dunia;
afterEach(() => d?.buang());
const tunggu = () => {
  const ms = muat(d.env).pengawal.had_tunggu_ms;
  return d.tidur.filter((x) => x === ms).length;
};

describe("the watcher at the per-minute limit", () => {
  it("waits for the next minute, reads again and finishes the run", async () => {
    d = new Dunia();
    d.had429 = (n) => n === 2;
    const l = await d.lari();
    expect(l.status).toBe("asas");
    expect(l.had_minit).toBe(1);
    expect(tunggu()).toBe(1);
  });

  it("fails the run when the same read is refused twice", async () => {
    d = new Dunia();
    d.had429 = (n) => n === 2 || n === 3;
    const l = await d.lari();
    expect(l.status).toBe("gagal");
    expect(l.sebab).toContain("429");
    expect(tunggu()).toBe(1);
  });

  it("stops waiting after pengawal.had_maks refusals in one run", async () => {
    d = new Dunia({ pengawal: { had_maks: 1 } });
    d.had429 = (n) => n === 1 || n === 3;
    const l = await d.lari();
    expect(l.status).toBe("gagal");
    expect(l.had_minit).toBe(1);
  });

  it("also covers the read made again after a top-up", async () => {
    d = new Dunia({ dana: { amaran_baki: 0, henti_baki: 1000, isi: 200 } });
    d.bakiPenyewa(5000);
    d.kreditEjen = 0;
    d.had429 = (n) => n === 2;
    const l = await d.lari();
    expect(l.status).toBe("asas");
    expect(d.diisi).toEqual([200]);
    expect(l.had_minit).toBe(1);
  });

  it("says nothing about waits in a run that had none", async () => {
    d = new Dunia();
    expect(await d.lari()).not.toHaveProperty("had_minit");
  });
});

it("knows the limit from other refusals", () => {
  expect(kenaHadMinit(new TabirRalat("ralat.t3", { mesej: "HTTP 429" }))).toBe(true);
  expect(kenaHadMinit(new KontrakRalat("fuel_per_minute: x"))).toBe(true);
  expect(kenaHadMinit(new KreditRalat("pengawal", 429, 0))).toBe(false);
  expect(kenaHadMinit(new TabirRalat("ralat.t3", { mesej: "HTTP 500" }))).toBe(false);
  expect(kenaHadMinit(null)).toBe(false);
});
