import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Aktiviti } from "../src/klien.ts";
import { ringkasGuna } from "../src/log.ts";
import { lari, rumahSementara, type Rumah } from "./bantu.ts";

let r: Rumah;
beforeEach(() => { r = rumahSementara(); });
afterEach(() => r.buang());

const e = (ms: number, actor: string, fn: string, outcome: string): Aktiviti => ({
  seq_no: ms, timestamp_ms: ms, actor, contract: "tabir-cf", function: fn, outcome, custom: { ejen_peranan: actor },
});

describe("tabir log / guna", () => {
  it("shows only entries inside the --jam window", async () => {
    const satu = JSON.parse((await lari(["log", "--jam", "1", "--json"], r.env)).keluar) as Aktiviti[];
    const sehari = JSON.parse((await lari(["log", "--json"], r.env)).keluar) as Aktiviti[];
    expect(satu.length).toBeGreaterThan(0);
    expect(sehari.length).toBeGreaterThan(satu.length);
    const had = Date.UTC(2026, 10, 16, 11, 0, 0);
    expect(satu.every((x) => x.timestamp_ms >= had)).toBe(true);
  });

  it("counts calls, denials and errors per UTC day, agent and function", () => {
    const hari1 = Date.UTC(2026, 10, 15, 23, 0, 0);
    const hari2 = Date.UTC(2026, 10, 16, 1, 0, 0);
    const g = ringkasGuna([
      e(hari1, "a", "cf-baca", "success"), e(hari2, "a", "cf-baca", "success"),
      e(hari2 + 1, "a", "cf-baca", "error"), e(hari2 + 2, "a", "cf-purge-url", "denied"),
    ]);
    expect(g).toEqual([
      { hari: "2026-11-15", peranan: "a", ejen: "a", fungsi: "cf-baca", jumlah: 1, dinafikan: 0, ralat: 0 },
      { hari: "2026-11-16", peranan: "a", ejen: "a", fungsi: "cf-baca", jumlah: 2, dinafikan: 0, ralat: 1 },
      { hari: "2026-11-16", peranan: "a", ejen: "a", fungsi: "cf-purge-url", jumlah: 1, dinafikan: 1, ralat: 0 },
    ]);
  });

  it("rejects a non-numeric window", async () => {
    expect((await lari(["guna", "--hari", "x"], r.env)).kod).toBe(2);
  });
});
