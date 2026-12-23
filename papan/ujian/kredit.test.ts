// Credits and refusals on the dashboard: counted from the activity log and the watcher's run log, never written as fixed text.
import { describe, expect, it } from "vitest";
import { janaHalaman, repoTerbuka } from "../src/jana.ts";
import { kumpul, type Sumber } from "../src/model.ts";
import { larian } from "../src/sumber.ts";

const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const KONFIG = { papan: { hari: 3, pautan_repo: "https://github.com/example/tabir" } };
const KOS = { kredit: 41, diukur: "2026-11-14" };

// Frozen fixture: three days, the watcher refused 3 times on the 15th (2 top-ups that day) and once on the 16th (1 top-up).
function sumber(): Sumber {
  const g = (hari: string, peranan: string, c: string, jumlah: number, dinafikan: number) =>
    ({ hari, peranan, ejen: did(c), fungsi: "cf-baca", jumlah, dinafikan, ralat: 0 });
  return {
    dijana: "2026-11-16T12:00:00Z",
    ejen: [{ peranan: "pengawal", did: did("a") }, { peranan: "siasat", did: did("b") }],
    pengawal: "pengawal",
    guna: [g("2026-11-15", "pengawal", "a", 100, 3), g("2026-11-16", "pengawal", "a", 50, 1), g("2026-11-16", "siasat", "b", 4, 0)],
    larian: [
      // Before the window: not counted, and the watcher's first run is then outside it.
      { masa: "2026-11-10T00:00:00Z", status: "ok", zon: 5, isi: { jumlah: 999, kali: 9 } },
      { masa: "2026-11-15T01:00:00Z", status: "ok", zon: 5, isi: { jumlah: 20_000, kali: 2 } },
      { masa: "2026-11-16T01:00:00Z", status: "ok", zon: 5, isi: { jumlah: 10_000, kali: 1 } },
      { masa: "2026-11-16T02:00:00Z", status: "ok", zon: 5 },
    ],
    sejarah: null,
    periksa: { masa: "2026-11-16T11:00:00Z", padanan: 0 },
    akaun: 1,
    kekerapan: { dns_minit: 60, tetapan_jam: 6 },
  };
}

describe("credits", () => {
  it("adds up the watcher's recorded top-ups inside the window and estimates calls × measured cost", () => {
    const d = kumpul(sumber(), 3, KOS);
    expect(d.pindahan).toEqual({ kredit: 30_000, kali: 3 });
    expect(d.ejen.map((e) => [e.peranan, e.jumlah, e.anggaran, e.dipindah])).toEqual([
      ["pengawal", 150, 150 * 41, 30_000],
      // The triage agent's top-ups are not in the watcher's run log: not recorded, not zero.
      ["siasat", 4, 4 * 41, null],
    ]);
  });

  it("has no estimate without a measured cost, and no moved figure without a run log", () => {
    const s = { ...sumber(), larian: null };
    const d = kumpul(s, 3);
    expect(d.ejen.every((e) => e.anggaran === null && e.dipindah === null)).toBe(true);
    expect(d.pindahan).toBeNull();
  });

  it("counts an older top-up line with no count as one top-up", () => {
    const s = sumber();
    s.larian = [{ masa: "2026-11-16T01:00:00Z", status: "ok", zon: 5, isi: { jumlah: 4_000, kali: 0 } }];
    expect(kumpul(s, 3, KOS).pindahan).toEqual({ kredit: 4_000, kali: 1 });
  });
});

describe("refusals by cause", () => {
  it("matches refusals to the watcher's top-ups day by day; the rest are counted apart", () => {
    const d = kumpul(sumber(), 3, KOS);
    expect(d.dinafikan).toBe(4);
    // 15th: 3 refused, 2 top-ups -> 2 + 1. 16th: 1 refused, 1 top-up -> 1 + 0.
    expect(d.penolakan).toEqual({ isi: 3, kecil: 0, lain: 1, ukuran: null });
  });

  // Shaped like the measured 18 Dec: 27 runs whose 4,000-credit top-up ran out before the run was done
  // (each: the refusal, the top-up, the refused retry), 7 runs whose top-up covered the call, 61 refusals, a rich tenant.
  function hari18(): Sumber {
    const s = sumber();
    s.dijana = "2026-11-18T23:00:00Z";
    s.guna = [{ hari: "2026-11-18", peranan: "pengawal", ejen: did("a"), fungsi: "cf-baca", jumlah: 900, dinafikan: 61, ralat: 0 }];
    const jam = (n: number) => `2026-11-18T${String(n).padStart(2, "0")}:00:00Z`;
    s.larian = [
      ...Array.from({ length: 27 }, (_, n) => ({ masa: `2026-11-18T02:${String(n + 10)}:00Z`, status: "gagal" as const, zon: 5, baki: 101_000_000, isi: { jumlah: 4_000, kali: 1, perlu: 10_000 } })),
      ...Array.from({ length: 7 }, (_, n) => ({ masa: jam(n + 9), status: "ok" as const, zon: 5, baki: 101_000_000, isi: { jumlah: 10_000, kali: 1, perlu: 10_000 } })),
    ];
    return s;
  }

  it("counts a run that failed after a top-up smaller than one call as two refusals, not as a tenant short of credit", () => {
    expect(kumpul(hari18(), 1, KOS).penolakan).toEqual({ isi: 7, kecil: 54, lain: 0, ukuran: { isi: 4_000, perlu: 10_000 } });
  });

  it("says on a line of its own that those runs were refused twice because the top-up ran out, never that the tenant could not spare the credit", () => {
    const [en, ms] = janaHalaman(hari18(), { papan: { ...KONFIG.papan, hari: 1, kos_baca: KOS } }).map((h) => h.html);
    expect(en).toContain("<li><b>54</b> <span>Early runs, refused twice because a 4,000-credit top-up ran out before the end.</span></li>");
    expect(ms).toContain("<li><b>54</b> <span>Larian awal, ditolak dua kali kerana isian 4,000 kredit habis sebelum larian siap.</span></li>");
    expect(en).toContain("<li><b>7</b> <span>Ran out of credit mid-run. Topped up, and the retry went through.</span></li>");
    for (const h of [en, ms]) {
      expect(h).not.toMatch(/no top-up the same day|could not spare|Not matched to a top-up|tidak dapat memberi/);
      // The top-up paid for 98 reads before it ran out; it was never smaller than one call (ADR-0010, ADR-0014).
      expect(h).not.toMatch(/smaller than the|lebih kecil daripada|10,000/);
    }
  });

  it("says the same without a size when the failed runs do not share one", () => {
    const s = hari18();
    s.larian![0] = { ...s.larian![0]!, isi: { jumlah: 6_000, kali: 1, perlu: 10_000 } };
    const [en, ms] = janaHalaman(s, { papan: { ...KONFIG.papan, hari: 1, kos_baca: KOS } }).map((h) => h.html);
    expect(en).toMatch(/<b>\d+<\/b> <span>Early runs, refused twice because the top-up ran out before the end\./);
    expect(ms).toMatch(/<b>\d+<\/b> <span>Larian awal, ditolak dua kali kerana isian itu habis sebelum larian siap\./);
    for (const h of [en, ms]) expect(h).not.toMatch(/did not cover the call|tidak menampung panggilan/);
  });

  it("says the watcher tops up more than once in a run, not once", () => {
    const [en, ms] = janaHalaman(hari18(), { papan: { ...KONFIG.papan, hari: 1, kos_baca: KOS } }).map((h) => h.html);
    expect(en).toContain("up to three times in one run");
    expect(ms).toContain("hingga tiga kali dalam satu larian");
    expect(en).not.toContain("tops its own agent up once");
  });

  it("names no top-up size when the failed runs do not share one", () => {
    const s = hari18();
    s.larian![0] = { ...s.larian![0]!, isi: { jumlah: 6_000, kali: 1, perlu: 10_000 } };
    expect(kumpul(s, 1, KOS).penolakan?.ukuran).toBeNull();
  });

  it("never matches more top-ups than refusals on a day", () => {
    const s = sumber();
    s.guna = s.guna!.map((g) => ({ ...g, dinafikan: 0 }));
    expect(kumpul(s, 3, KOS).penolakan).toEqual({ isi: 0, kecil: 0, lain: 0, ukuran: null });
  });

  it("is null without an activity log", () => {
    expect(kumpul({ ...sumber(), guna: null }, 3, KOS).penolakan).toBeNull();
  });
});

describe("when the watcher started", () => {
  it("is null when the first run is before the window", () => {
    expect(kumpul(sumber(), 3, KOS).mula).toBeNull();
  });

  it("counts the runs skipped for credit before the first complete run, with the tenant balance at those runs only", () => {
    const s = sumber();
    s.larian = [
      { masa: "2026-11-14T18:00:00Z", status: "gagal", zon: 0, baki: 16_507.8 },
      { masa: "2026-11-14T19:00:00Z", status: "dilangkau", zon: 0, sebab: "kredit_ejen", baki: 12_307.8 },
      { masa: "2026-11-15T00:00:00Z", status: "dilangkau", zon: 0, sebab: "kredit_ejen", baki: 12_000 },
      { masa: "2026-11-15T00:30:00Z", status: "dilangkau", zon: 0, sebab: "meterai" },
      // After the tenant top-up the run still failed: its balance is not part of the paused stretch.
      { masa: "2026-11-15T02:00:00Z", status: "gagal", zon: 0, baki: 101_012_307 },
      { masa: "2026-11-15T09:00:00Z", status: "ok", zon: 5 },
      { masa: "2026-11-16T00:00:00Z", status: "dilangkau", zon: 0, sebab: "kredit_ejen", baki: 5 },
    ];
    expect(kumpul(s, 3, KOS).mula).toEqual({ hari: "2026-11-14", sampai: "2026-11-15", dijeda: 2, bakiMaks: 12_307 });
  });
});

describe("run lines read for the dashboard", () => {
  it("keeps the top-up and the balance, a skip's reason, and never a failure's message", () => {
    expect(larian([
      { tamat: "2026-11-15T01:00:00Z", status: "ok", zon: 3, baki: 100.5, isi: { jumlah: 4000, perlu: 10000 } },
      { tamat: "2026-11-15T02:00:00Z", status: "gagal", zon: 0, sebab: "zone kedai.example.test failed" },
      { tamat: "2026-11-15T03:00:00Z", status: "dilangkau", zon: 0, sebab: "kredit_ejen" },
    ])).toEqual([
      { masa: "2026-11-15T01:00:00Z", status: "ok", zon: 3, baki: 100.5, isi: { jumlah: 4000, kali: 1, perlu: 10000 } },
      { masa: "2026-11-15T02:00:00Z", status: "gagal", zon: 0 },
      { masa: "2026-11-15T03:00:00Z", status: "dilangkau", zon: 0, sebab: "kredit_ejen" },
    ]);
  });
});

describe("page", () => {
  const halaman = (repoAwam?: boolean) =>
    janaHalaman(sumber(), { papan: { ...KONFIG.papan, kos_baca: KOS } }, repoAwam === undefined ? {} : { repoAwam });

  const wiraKredit = (html: string) => /<dl class="wira-kredit">.*?<\/dl>/s.exec(html)?.[0] ?? "";

  it("leads the hero with the estimate, the sum of the table's column, and puts what was moved under it", () => {
    const [en, ms] = halaman().map((h) => wiraKredit(h.html));
    // (150 watcher calls + 4 triage calls) × 41
    for (const h of [en, ms]) expect(h).toContain('<dd class="angka">6,314</dd>');
    expect(en).toContain("Estimated for the agents listed below");
    expect(en).toContain("30,000 moved in 3 top-ups");
    expect(ms).toContain("30,000 dipindah dalam 3 isian");
  });

  it("leads with the moved figure when an agent with calls has no measured cost, since the sum would be too small", () => {
    // The public check's agent has its own cost, not measured here; the other two have one.
    const s = sumber();
    s.ejen.push({ peranan: "awam", did: did("c") });
    s.guna!.push({ hari: "2026-11-16", peranan: "awam", ejen: did("c"), fungsi: "semak-domain", jumlah: 5, dinafikan: 0, ralat: 0 });
    const [en] = janaHalaman(s, { papan: { ...KONFIG.papan, kos_baca: KOS } }).map((h) => wiraKredit(h.html));
    expect(en).toContain('<dd class="angka">30,000</dd>');
    expect(en).not.toContain("Estimated");
  });

  it("shows a per-agent table and the refusal split, from the counts", () => {
    const [en, ms] = halaman().map((h) => h.html);
    expect(en).toContain("Credits consumed");
    expect(en).toContain("Calls and credits per agent");
    expect(en).toContain("6,150");
    expect(en).toContain("<b>3</b> <span>Ran out of credit mid-run.");
    expect(en).toContain("<b>1</b> <span>Not matched to a top-up.");
    expect(en).toContain("in 3 top-ups");
    expect(en).not.toContain("had no grant for");
    expect(ms).toContain("Kredit digunakan");
  });

  it("says one top-up and one pause in the singular", () => {
    const s = sumber();
    s.larian = [
      { masa: "2026-11-14T19:00:00Z", status: "dilangkau", zon: 0, sebab: "kredit_ejen", baki: 12_307.8 },
      { masa: "2026-11-16T01:00:00Z", status: "ok", zon: 5, isi: { jumlah: 10_000, kali: 1 } },
    ];
    const [en, ms] = janaHalaman(s, { papan: { ...KONFIG.papan, kos_baca: KOS } }).map((h) => h.html);
    expect(en).toContain("in one top-up");
    expect(en).not.toContain("1 top-ups");
    expect(en).toContain("paused itself once");
    expect(ms).toContain("dalam satu isian");
  });

  it("drops the source link and the clone command when the repository is not public", () => {
    for (const h of halaman(false)) {
      expect(h.html).not.toContain(KONFIG.papan.pautan_repo);
      expect(h.html).not.toContain("git clone");
    }
    for (const h of halaman(true).filter((x) => !x.fail.includes("run/") && !x.fail.includes("check/") && !x.fail.endsWith("404.html"))) expect(h.html).toContain(`git clone ${KONFIG.papan.pautan_repo}`);
  });
});

describe("repository check", () => {
  const jawab = (status: number) => (async () => new Response("", { status })) as unknown as typeof fetch;

  it("is public only on a 200 to a request with no token", async () => {
    expect(await repoTerbuka("https://github.com/example/tabir", jawab(200))).toBe(true);
    expect(await repoTerbuka("https://github.com/example/tabir", jawab(404))).toBe(false);
    expect(await repoTerbuka("https://github.com/example/tabir", (async () => { throw new Error("offline"); }) as typeof fetch)).toBe(false);
    expect(await repoTerbuka("http://github.com/example/tabir", jawab(200))).toBe(false);
  });

  it("sends no token", async () => {
    let pengepala: RequestInit["headers"];
    const ambil = (async (_u: string, init?: RequestInit) => { pengepala = init?.headers; return new Response("", { status: 200 }); }) as typeof fetch;
    await repoTerbuka("https://github.com/example/tabir", ambil);
    expect(pengepala).toBeUndefined();
  });
});
