// Draining the triage queue: verdict -> alert level, decision lines with
// detect-to-verdict time, daily limit with one summary, no retry, time budget.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { penterjemah } from "../../cli/src/bahasa.ts";
import { muat } from "../../cli/src/konfig.ts";
import type { Tahap } from "../src/notify.ts";
import type { BarisKeputusan, Perubahan } from "../src/sejarah.ts";
import { SiasatRalat, type Keputusan, type Penilaian } from "../src/siasat.ts";
import { failBarisan, prosesBarisan } from "../src/triage.ts";
import { Dunia } from "./bantu.ts";
import { perubahan } from "./bantu-siasat.ts";

let d: Dunia | undefined;
afterEach(() => {
  d?.buang();
  d = undefined;
});

function nilai(keputusan: Keputusan): Penilaian {
  return { keputusan, sebab: `Because ${keputusan}.`, bukti: ["tabir cf dns"], tindakan_cadangan: "Look.", alat: [], dinafikan: 0 };
}

async function salir(
  siasat: (p: Perubahan) => Promise<Penilaian>,
  barisan: Perubahan[],
  konfig: object = {},
  langkahMs = 60_000,
) {
  const w = (d ??= new Dunia({ siasat: konfig }));
  const k = muat(w.env);
  const fail = failBarisan(k);
  if (barisan.length) {
    mkdirSync(dirname(fail), { recursive: true });
    writeFileSync(fail, barisan.map((p) => JSON.stringify(p) + "\n").join(""));
  }
  const amaran: { mesej: string; tahap: Tahap }[] = [];
  const r = await prosesBarisan({
    k, t: penterjemah("en"), tulisRalat: () => {},
    beritahu: async (mesej, tahap) => {
      amaran.push({ mesej, tahap });
    },
    siasat,
    sekarang: () => (w.kini += langkahMs),
  });
  const keputusan = existsSync(`${k.state}/sejarah.jsonl`) ? w.jsonl<BarisKeputusan>("sejarah.jsonl") : [];
  const baki = existsSync(fail) ? readFileSync(fail, "utf8").split("\n").filter(Boolean).length : 0;
  return { r, amaran, keputusan, baki };
}

const tiga = (): Perubahan[] => (["dijangka", "perlu_semak", "mencurigakan"] as const).map((x) => perubahan(x));

describe("triage queue", () => {
  it("maps each verdict to its alert level and writes one decision line per change", async () => {
    const { r, amaran, keputusan, baki } = await salir(async (p) => nilai(p.selepas?.kandungan as Keputusan), tiga());
    expect(r).toEqual({ disiasat: 3, gagal: 0, lebihan: 0, baki: 0 });
    expect(amaran.map((a) => a.tahap)).toEqual(["info", "warn", "critical"]);
    expect(amaran[2]?.mesej).toMatch(/^Tabir siasat: suspicious\. Record added: app\.alpha\.example\.test \(A\).*Why: .*What to do: Look\.$/);
    expect(keputusan.map((x) => [x.baris, x.status, x.keputusan])).toEqual([
      ["keputusan", "ok", "dijangka"], ["keputusan", "ok", "perlu_semak"], ["keputusan", "ok", "mencurigakan"],
    ]);
    // Detected at 12:17:05; the test clock starts at 12:17:00 and moves a minute per read.
    expect(keputusan[0]?.masa_kesan).toBe("2026-11-16T12:17:05.000Z");
    expect(keputusan.every((x) => x.saat > 0 && x.saat <= 15 * 60)).toBe(true);
    expect(baki).toBe(0);
  });

  it("says when the record text forced a verdict up", async () => {
    const { amaran } = await salir(async () => ({ ...nilai("perlu_semak"), dinaikkan: "suntikan" }), [perubahan()]);
    expect(amaran[0]?.mesej).toContain("addresses the agent");
  });

  it("stops at the daily limit with one summary, and starts again the next day", async () => {
    let dipanggil = 0;
    const s = async () => (dipanggil++, nilai("dijangka"));
    const a = await salir(s, tiga(), { had_sehari: 1 });
    expect(a.r).toEqual({ disiasat: 1, gagal: 0, lebihan: 2, baki: 0 });
    expect(a.amaran.map((x) => x.tahap)).toEqual(["info", "warn"]);
    expect(a.amaran[1]?.mesej).toContain("daily triage limit (1)");
    expect(a.keputusan.map((x) => x.status)).toEqual(["ok", "lebihan", "lebihan"]);

    const b = await salir(s, [perubahan()], { had_sehari: 1 });
    expect(b.r.lebihan).toBe(1);
    expect(b.amaran).toEqual([]);

    if (d) d.kini += 24 * 3_600_000;
    const c = await salir(s, [perubahan()], { had_sehari: 1 });
    expect(c.r.disiasat).toBe(1);
    expect(dipanggil).toBe(2);
  });

  it("records a failed session once, warns, and does not retry it", async () => {
    let dipanggil = 0;
    const { r, amaran, keputusan, baki } = await salir(async () => {
      dipanggil++;
      throw new SiasatRalat("siasat_sesi_gagal", "rc 1 quota");
    }, [perubahan()]);
    expect(dipanggil).toBe(1);
    expect(r).toEqual({ disiasat: 0, gagal: 1, lebihan: 0, baki: 0 });
    expect(amaran).toHaveLength(1);
    expect(amaran[0]?.tahap).toBe("warn");
    expect(amaran[0]?.mesej).toContain("check this record in Cloudflare yourself");
    expect(keputusan[0]).toMatchObject({ status: "gagal", ralat: "siasat_sesi_gagal: rc 1 quota" });
    expect(baki).toBe(0);
  });

  it("leaves the rest queued when the time budget runs out", async () => {
    const { r, baki } = await salir(async () => nilai("dijangka"), tiga(), { bajet_minit: 2 }, 60_000);
    expect(r.disiasat).toBeLessThan(3);
    expect(r.baki).toBe(baki);
    expect(baki).toBeGreaterThan(0);
  });

  it("keeps the queue untouched when no launcher is configured", async () => {
    let dipanggil = 0;
    const { r, baki, keputusan } = await salir(async () => (dipanggil++, nilai("dijangka")), tiga(), { arahan: "" });
    expect(dipanggil).toBe(0);
    expect(r.baki).toBe(3);
    expect(baki).toBe(3);
    expect(keputusan).toEqual([]);
  });
});
