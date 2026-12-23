// The domain watch in the published counts (ADR-0026): other people's requests and our tests apart, no domain, the
// check against Terminal 3 still over every row; and the cron script that starts Node only when there is work.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Aktiviti, HasilLog } from "../../cli/src/klien.ts";
import { muat, type Konfig } from "../../cli/src/konfig.ts";
import { OlokKlien } from "../../cli/src/olok.ts";
import { StorPantau, type EntriPantau } from "../../cli/src/pantau-stor.ts";
import { janaKeluaran } from "../src/jana.ts";
import { kumpul } from "../src/model.ts";
import { binaSumber } from "../src/sumber.ts";

const KINI = Date.parse("2026-11-16T16:20:00Z");
const HARI = 86_400_000;
const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const AWAM = did("e");

let tmp: string;
let k: Konfig;
let stor: StorPantau;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "tabir-pantau-"));
  mkdirSync(join(tmp, "konfig", "agen"), { recursive: true });
  mkdirSync(join(tmp, "state"));
  writeFileSync(join(tmp, "konfig", "agen", "pengawal.json"), JSON.stringify({ did: did("a"), kunci: "palsu" }));
  writeFileSync(join(tmp, "state", "did-awam.txt"), AWAM);
  k = muat({ HOME: tmp, TABIR_KONFIG_DIR: join(tmp, "konfig"), TABIR_STATE_DIR: join(tmp, "state"), TABIR_KONFIG: join(tmp, "tiada.json") });
  k.papan.hari = 3;
  stor = new StorPantau(k.pantau);
  stor.sedia();
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

let seq = 0;
const baris = (actor: string, masa: number, sumber = "awam", extra: Partial<Aktiviti> = {}): Aktiviti => ({
  seq_no: ++seq, timestamp_ms: masa, actor, contract: "tabir-semak", function: "semak-domain", outcome: "success",
  custom: { ejen_peranan: "awam", fungsi: "semak-domain", sumber }, ...extra,
});
const klien = (entri: Aktiviti[]) => new (class extends OlokKlien {
  override async log(): Promise<HasilLog> { return { entri, terpotong: false }; }
  override async kiraAktiviti(dari: number, hingga: number) { return entri.filter((e) => e.timestamp_ms >= dari && e.timestamp_ms < hingga).length; }
})("/tiada");
const entri = (x: Partial<EntriPantau>): EntriPantau => ({
  id: "0".repeat(64), sumber: "awam", laluan: "A", did: null, mula: "2026-11-15T00:00:00Z", tamat: "2026-12-15T00:00:00Z",
  dana: 20000, isi: 0, panggilan: 1, sedia: true, seterusnya: 0, ...x,
});

describe("counting", () => {
  it("has no block before anybody asks", async () => {
    const d = kumpul(await binaSumber(klien([baris(AWAM, KINI - 1000)]), k, KINI), 3);
    expect(d.pantau).toBeNull();
    expect(d.semak?.semakan).toBe(1);
  });

  it("keeps watch agents out of the five agents' calls and inside the check against Terminal 3", async () => {
    stor.tulisDaftar({
      aktif: [entri({ did: did("b") }), entri({ did: did("c"), sumber: "ujian" })],
      tamat: [{ sumber: "awam", laluan: "A", did: did("d"), panggilan: 2 }],
    });
    // Prepared for a test and not in the register yet.
    stor.tulisKunci("ujian", { did: did("f"), kunci: "palsu", key_id: "k" });
    const log = [
      baris(AWAM, KINI - HARI), baris(did("b"), KINI - HARI), baris(did("d"), KINI - HARI), baris(did("d"), KINI - 1000),
      baris(did("c"), KINI - HARI, "ujian"), baris(did("f"), KINI - HARI, "ujian"), baris(did("b"), KINI - 1000, "awam", { outcome: "denied" }),
    ];
    const s = await binaSumber(klien(log), k, KINI);
    const d = kumpul(s, 3);
    expect(d.pantau).toEqual({ permintaan: 2, aktif: 1, did_sendiri: 2, panggilan: 3, kredit: 303, ujian: 1 });
    expect(d.ejen.map((e) => [e.peranan, e.jumlah])).toEqual([["pengawal", 0], ["awam", 1]]);
    expect(d.guna?.map((g) => g.peranan)).toEqual(["pengawal", "awam"]);
    expect(d.semak).toMatchObject({ semakan: 1, ujian: 0 });
    expect(d.semakan).toMatchObject({ t3: 5, log: 5, pantau: 4, sepadan: true });
    // The sentence under the chart must hold for the bars above it: whole days, watch agents left out.
    const carta = (d.guna ?? []).flatMap((g) => g.sehari.slice(0, -1)).reduce((a, b) => a + b, 0);
    expect(carta).toBe(1);
    const muka = String(janaKeluaran(s, k).find((f) => f.fail === "index.html")?.isi);
    expect(muka).toContain(`${carta} are in the chart, and 4 came from agents that watch one domain`);
    expect(muka).not.toContain("The chart shows the same");
    const json = String(janaKeluaran(s, k).find((f) => f.fail === "data.json")?.isi);
    expect(json).not.toContain(did("b"));
  });

  it("counts one visitor as one, whatever the public agent read for watches (route B)", async () => {
    stor.tulisDaftar({ aktif: [entri({ laluan: "B" })], tamat: [] });
    const pantau = [KINI - 9_000_000, KINI - 5_400_000, KINI - 1_800_000];
    for (const m of pantau) stor.catatAwam({ mula: m - 2000, tamat: m, sumber: "awam" });
    // The visitor's check lands in the same second as a watch's read.
    const log = [...pantau.map((m) => baris(AWAM, m - 500)), baris(AWAM, pantau[1]! - 1500)];
    const d = kumpul(await binaSumber(klien(log), k, KINI), 3);
    expect(d.semak?.semakan).toBe(1);
    expect(d.pantau).toMatchObject({ permintaan: 1, did_sendiri: 0, panggilan: 3 });
  });
});

describe("deploy/pantau.sh", () => {
  const SKRIP = fileURLToPath(new URL("../../deploy/pantau.sh", import.meta.url));
  /** `echo` stands in for Node: any output means Node would have started. */
  const mula = () => execFileSync("sh", [SKRIP, "echo"], { env: { PATH: process.env.PATH, HOME: tmp, TABIR_STATE_DIR: join(tmp, "state") } }).toString().includes("pantau tik");
  const minta = (c: string, masa: number) => {
    stor.tulisPermintaan({ id: c.repeat(64), domain: "example.com", masa: new Date(masa).toISOString(), sumber: "ujian" });
    utimesSync(join(k.pantau.folder, "permintaan", `${c.repeat(64)}.json`), masa / 1000, masa / 1000);
  };

  it("starts Node for a first request, a new request, a stop and a due read, and for nothing else", () => {
    const kini = Date.now();
    expect(mula()).toBe(false);
    minta("1", kini - 60_000);
    expect(mula()).toBe(true);
    stor.tulisSeterusnya(kini + 3_600_000, kini - 30_000);
    expect(mula()).toBe(false);
    // Arrived while the last run was still going: newer than its start.
    minta("2", kini - 20_000);
    expect(mula()).toBe(true);
    stor.tulisSeterusnya(kini + 3_600_000, kini);
    expect(mula()).toBe(false);
    writeFileSync(join(k.pantau.folder, "henti", "1".repeat(64)), "");
    expect(mula()).toBe(true);
    stor.selesaiHenti("1".repeat(64));
    stor.tulisSeterusnya(kini - 5000, kini);
    expect(mula()).toBe(true);
    for (const c of ["1", "2"]) stor.lupakan(c.repeat(64));
    expect(mula()).toBe(false);
    // The bot may have messages: asked for by the engine, and only until it takes the mark away.
    stor.tulisTanya(true);
    expect(mula()).toBe(true);
    stor.tulisTanya(false);
    expect(mula()).toBe(false);
  });
});
