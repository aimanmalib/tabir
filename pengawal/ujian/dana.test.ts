// Credit guard: unsealed accounts and the tenant balance, checked before any contract call.
import { afterEach, describe, expect, it } from "vitest";
import type { Larian } from "../src/sejarah.ts";
import { nilaiBaki } from "../src/dana.ts";
import { Dunia, JAM } from "./bantu.ts";

const DANA = { amaran_baki: 500, henti_baki: 100 };
const HARI = 24 * JAM;

let d: Dunia;
afterEach(() => d?.buang());

describe("nilaiBaki", () => {
  it("stops below henti_baki, warns below amaran_baki, and 0 turns a check off", () => {
    expect(nilaiBaki(99, DANA)).toBe("henti");
    expect(nilaiBaki(100, DANA)).toBe("amaran");
    expect(nilaiBaki(500, DANA)).toBe("cukup");
    expect(nilaiBaki(null, DANA)).toBe("tidak_diketahui");
    expect(nilaiBaki(5, { amaran_baki: 0, henti_baki: 0 })).toBe("cukup");
  });
});

describe("watcher credit guard", () => {
  it("skips an account without a sealed token, with no call for it, and names it once", async () => {
    d = new Dunia({ dana: DANA });
    d.meterai(["utama"]);
    const l = await d.lari();
    expect(l).toMatchObject({ status: "asas", zon: 2 });
    expect(d.akaunDibaca.length).toBeGreaterThan(0);
    expect(d.akaunDibaca.every((a) => a === "utama")).toBe(true);
    const nama = d.amaran.filter((a) => a.mesej.includes("kedua"));
    expect(nama).toHaveLength(1);
    expect(nama[0]?.tahap).toBe("info");
    await d.lari();
    expect(d.amaran.filter((a) => a.mesej.includes("kedua"))).toHaveLength(1);
  });

  it("watches an account sealed later without a config edit, and never reads a purge token as one", async () => {
    d = new Dunia({ dana: DANA, akaun: ["utama"] });
    d.meterai(["utama", "kedua", "purge_utama"]);
    const l = await d.lari();
    expect(l.status).toBe("asas");
    expect(new Set(d.akaunDibaca)).toEqual(new Set(["utama", "kedua"]));
    expect(d.amaran.filter((a) => a.tahap === "info")).toHaveLength(0);
  });

  it("keeps to the listed accounts when akaun_dari_meterai is off", async () => {
    d = new Dunia({ dana: DANA, akaun: ["utama"], pengawal: { akaun_dari_meterai: false } });
    d.meterai(["utama", "kedua"]);
    await d.lari();
    expect(new Set(d.akaunDibaca)).toEqual(new Set(["utama"]));
  });

  it("runs on sealed accounts alone when the config lists none", async () => {
    d = new Dunia({ dana: DANA, akaun: [] });
    d.meterai(["kedua"]);
    const l = await d.lari();
    expect(l.status).toBe("asas");
    expect(new Set(d.akaunDibaca)).toEqual(new Set(["kedua"]));
  });

  it("makes no Terminal 3 call at all when no account is sealed", async () => {
    d = new Dunia({ dana: DANA });
    d.meterai([]);
    const l = await d.lari();
    expect(l).toMatchObject({ status: "dilangkau", sebab: "meterai", zon: 0 });
    expect(d.panggilan).toBe(0);
    expect(d.bakiDibaca).toBe(0);
    expect(d.jsonl<Larian>("larian.jsonl").map((x) => x.sebab)).toEqual(["meterai"]);
  });

  it("skips the run below henti_baki without one cf-baca call and warns once a day", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(99);
    const l = await d.lari();
    expect(l).toMatchObject({ status: "dilangkau", sebab: "baki", baki: 99 });
    expect(d.panggilan).toBe(0);
    expect(d.bakiDibaca).toBe(1);
    const henti = () => d.amaran.filter((a) => a.tahap === "warn" && a.mesej.includes("99"));
    expect(henti()).toHaveLength(1);
    await d.lari();
    expect(d.panggilan).toBe(0);
    expect(henti()).toHaveLength(1);
    d.kini += HARI;
    await d.lari();
    expect(henti()).toHaveLength(2);
  });

  it("runs again once the balance is back above henti_baki", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(50);
    await d.lari();
    d.bakiPenyewa(10_000);
    const l = await d.lari();
    expect(l.status).toBe("asas");
    expect(d.panggilan).toBeGreaterThan(0);
  });

  it("warns once a day below amaran_baki but still runs", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(300);
    const l = await d.lari();
    expect(l).toMatchObject({ status: "asas", baki: 300 });
    expect(d.panggilan).toBeGreaterThan(0);
    await d.lari();
    expect(d.amaran.filter((a) => a.tahap === "warn" && a.mesej.includes("300"))).toHaveLength(1);
  });

  it("keeps running when the balance cannot be read, and says so", async () => {
    d = new Dunia({ dana: DANA });
    d.bakiPenyewa(null);
    const l = await d.lari();
    expect(l.status).toBe("asas");
    expect(l.baki).toBeUndefined();
    expect(d.ralat.some((r) => r.includes("balance_unavailable"))).toBe(true);
  });
});
