import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { muatKamus } from "../../cli/src/bahasa.ts";
import type { Asas, Perubahan } from "../src/sejarah.ts";
import { Dunia, JAM, MULA, ZON_ALPHA, ZON_BETA } from "./bantu.ts";

const DASAR = {
  mesti_kelabu: ["live.beta.example.test", "*.grey.example.test"],
  tls_min: { utama: "1.3" },
  abai: [{ nama: "_acme-challenge.*", jenis: "TXT" }],
};

let d: Dunia;
afterEach(() => d?.buang());

describe("watcher run", () => {
  it("records a silent baseline on the first run", async () => {
    d = new Dunia({}, DASAR);
    const l = await d.lari();
    expect(l).toMatchObject({ status: "asas", zon: 3, rekod: 15, perubahan: 0 });
    expect(d.amaran.filter((a) => a.tahap !== "warn")).toEqual([]);
    expect(d.siasat).toEqual([]);
    const asas = JSON.parse(d.baca(`asas/${ZON_BETA}.json`)) as Asas;
    expect(asas.rekod).toHaveLength(5);
    expect(Object.keys(asas.rekod[0] ?? {}).sort()).toEqual(["id", "jenis", "kandungan", "nama", "proxied", "ttl"]);
    expect(d.jsonl<{ status: string }>("larian.jsonl").map((x) => x.status)).toEqual(["asas"]);
  });

  it("reports no change when nothing moved", async () => {
    d = new Dunia({}, DASAR);
    await d.lari();
    const l = await d.lari();
    expect(l).toMatchObject({ status: "ok", perubahan: 0 });
    expect(existsSync(join(d.state, "sejarah.jsonl"))).toBe(false);
  });

  it("detects added, removed, changed and proxied-flipped records, then moves the baseline", async () => {
    d = new Dunia({}, DASAR);
    await d.lari();
    d.ubahDns(ZON_ALPHA, (r) => {
      const keluar = r.filter((x) => x.type !== "AAAA");
      for (const x of keluar) {
        if (x.type === "TXT") x.content = '"v=spf1 include:mail.example.test -all"';
        if (x.type === "CNAME") x.proxied = false;
      }
      keluar.push({ id: "0123456789abcdef0123456789abcdef", name: "new.alpha.example.test", type: "A", content: "192.0.2.99", proxied: true, ttl: 1 });
      return keluar;
    });
    const l = await d.lari();
    expect(l).toMatchObject({ status: "ok", perubahan: 4 });
    const sejarah = d.jsonl<Perubahan>("sejarah.jsonl");
    expect(sejarah.map((p) => p.jenis).sort()).toEqual(["dibuang", "ditambah", "diubah", "proxied_bertukar"]);
    const ubah = sejarah.find((p) => p.jenis === "diubah");
    expect(ubah?.medan).toEqual(["kandungan"]);
    expect(ubah?.sebelum?.kandungan).toBe('"v=spf1 -all"');
    expect(sejarah.every((p) => p.zon_id === ZON_ALPHA && p.akaun === "utama" && p.larian === l.id)).toBe(true);
    expect(d.siasat.map((p) => p.jenis)).toEqual(sejarah.map((p) => p.jenis));
    // No grey name went orange: no alert.
    expect(d.amaran.filter((a) => a.tahap === "critical")).toEqual([]);
    // Baseline moved: the next run sees nothing new.
    expect((await d.lari()).perubahan).toBe(0);
  });

  it("ignores records matched by the policy ignore list", async () => {
    d = new Dunia({}, DASAR);
    await d.lari();
    d.ubahDns(ZON_BETA, (r) => [...r, { id: "fedcba9876543210fedcba9876543210", name: "_acme-challenge.beta.example.test", type: "TXT", content: '"token-1"', proxied: false, ttl: 60 }]);
    expect((await d.lari()).perubahan).toBe(0);
  });

  it("alerts critical at once when a must-be-grey name turns orange, before triage", async () => {
    d = new Dunia({}, DASAR);
    await d.lari();
    d.ubahDns(ZON_BETA, (r) => r.map((x) => (x.name === "live.beta.example.test" ? { ...x, proxied: true } : x)));
    await d.lari();
    const kritikal = d.amaran.filter((a) => a.tahap === "critical");
    expect(kritikal).toHaveLength(1);
    expect(kritikal[0]?.mesej).toContain("live.beta.example.test");
    expect(d.urutan.slice(-2)).toEqual(["notify:critical", "siasat:proxied_bertukar"]);
    expect(d.jsonl<Perubahan>("sejarah.jsonl")[0]?.mesti_kelabu).toBe(true);
    // A new orange record under a grey glob alerts too.
    d.ubahDns(ZON_BETA, (r) => [...r, { id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", name: "x.grey.example.test", type: "A", content: "192.0.2.5", proxied: true, ttl: 1 }]);
    await d.lari();
    expect(d.amaran.filter((a) => a.tahap === "critical")).toHaveLength(2);
  });

  it("does not alert for a grey name that stays grey or an orange name that is not listed", async () => {
    d = new Dunia({}, DASAR);
    await d.lari();
    d.ubahDns(ZON_ALPHA, (r) => r.map((x) => (x.name === "live.alpha.example.test" ? { ...x, proxied: true } : x)));
    d.ubahDns(ZON_BETA, (r) => r.map((x) => (x.name === "live.beta.example.test" ? { ...x, ttl: 120 } : x)));
    await d.lari();
    expect(d.amaran.filter((a) => a.tahap === "critical")).toEqual([]);
    expect(d.siasat).toHaveLength(2);
  });
});

describe("failures", () => {
  const MESEJ = muatKamus("ms")["pengawal.gagal_berturut"] ?? "";

  it("marks the run failed without retrying, and warns once a day after three in a row", async () => {
    d = new Dunia({}, DASAR);
    await d.lari();
    rmSync(join(d.fikstur, "cf", "kedua"), { recursive: true });
    const gagalMula = new Date(d.kini).toISOString();
    for (let i = 0; i < 2; i++) {
      const sebelum = d.panggilan;
      const l = await d.lari();
      expect(l).toMatchObject({ status: "gagal", sebab: "account_not_sealed" });
      // Zone list for `utama`, then `kedua` fails: no second attempt, no further call.
      expect(d.panggilan - sebelum).toBe(2);
    }
    expect(d.amaran.filter((a) => a.tahap === "warn" && a.mesej.includes("T3"))).toEqual([]);
    await d.lari();
    await d.lari();
    const warn = d.amaran.filter((a) => a.mesej.includes("T3"));
    expect(warn).toHaveLength(1);
    expect(warn[0]).toEqual({ tahap: "warn", mesej: MESEJ.replace("{masa}", gagalMula) });
    // Next day, still failing: one more.
    d.kini = MULA + 25 * JAM;
    await d.lari();
    expect(d.amaran.filter((a) => a.mesej.includes("T3"))).toHaveLength(2);
  });

  it("keeps the exact warning text from the design", () => {
    expect(MESEJ).toBe("Tabir tidak dapat membaca Cloudflare melalui T3 sejak {masa}; operasi lain tidak terjejas; semak status.terminal3.io / TG");
  });

  it("a success resets the streak", async () => {
    d = new Dunia({}, DASAR);
    await d.lari();
    const simpan = join(d.akar, "kedua");
    const { cpSync } = await import("node:fs");
    cpSync(join(d.fikstur, "cf", "kedua"), simpan, { recursive: true });
    rmSync(join(d.fikstur, "cf", "kedua"), { recursive: true });
    await d.lari();
    await d.lari();
    cpSync(simpan, join(d.fikstur, "cf", "kedua"), { recursive: true });
    expect((await d.lari()).status).toBe("ok");
    rmSync(join(d.fikstur, "cf", "kedua"), { recursive: true });
    await d.lari();
    expect(d.amaran.filter((a) => a.mesej.includes("T3"))).toEqual([]);
  });
});

describe("schedule, settings and pacing", () => {
  it("skips a run that is not due and makes no call", async () => {
    d = new Dunia({}, DASAR);
    await d.lari(10 * 60_000);
    const sebelum = d.panggilan;
    expect((await d.lari()).status).toBe("dilangkau");
    expect(d.panggilan).toBe(sebelum);
  });

  it("checks minimum TLS on its own schedule and warns once per low value", async () => {
    d = new Dunia({}, DASAR);
    const l1 = await d.lari();
    // Fixtures: every zone at 1.2; policy for `utama` is 1.3, `kedua` is report only.
    expect(l1.tetapan).toEqual({ zon: 3, tls_di_bawah: 2 });
    const tls = d.amaran.filter((a) => a.tahap === "warn");
    expect(tls).toHaveLength(2);
    expect(tls.every((a) => a.mesej.includes("1.3"))).toBe(true);
    const l2 = await d.lari();
    expect(l2.tetapan).toBeUndefined();
    d.kini = MULA + 6 * JAM;
    const l3 = await d.lari();
    expect(l3.tetapan).toEqual({ zon: 3, tls_di_bawah: 2 });
    expect(d.amaran.filter((a) => a.tahap === "warn")).toHaveLength(2);
  });

  it("waits jeda_ms between calls", async () => {
    d = new Dunia({ pengawal: { jeda_ms: 250 } }, DASAR);
    await d.lari();
    expect(d.tidur).toHaveLength(d.panggilan - 1);
    expect(new Set(d.tidur)).toEqual(new Set([250]));
  });
});
