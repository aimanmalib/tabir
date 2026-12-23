// Scene data for the demo film: receipts come from the agents' own calls, carry
// no account label or custom field, and the leak guard refuses any hostname.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Aktiviti } from "../../cli/src/klien.ts";
import { pendekDid } from "../../cli/src/konteks.ts";
import { PapanBocor } from "../src/kawal.ts";
import type { DataPapan } from "../src/model.ts";
import { babakVideo, jalanVideo, pilihResit } from "../src/video.ts";

const did = (c: string) => `did:t3n:${c.repeat(40)}`;
const PENGAWAL = did("a");
const PENYEWA = did("f");

function data(): DataPapan {
  return {
    contoh: false,
    dijana: "2026-12-18T12:00:00Z",
    hari: ["2026-12-17", "2026-12-18"],
    ejen: [{ peranan: "pengawal", did: pendekDid(PENGAWAL), jumlah: 30, anggaran: null, dipindah: null }, { peranan: "siasat", did: pendekDid(did("b")), jumlah: 2, anggaran: null, dipindah: null }],
    guna: [{ peranan: "pengawal", sehari: [10, 20] }, { peranan: "siasat", sehari: [2, 0] }],
    dinafikanSehari: [1, 2],
    dinafikan: 3,
    penolakan: null,
    pindahan: null,
    mula: null,
    semakan: null,
    zon: 7, zon_berekod: null, rekod: null,
    akaun: 2,
    larianTerakhir: null,
    perubahan: null,
    periksa: null,
    kekerapan: { dns_minit: 60, tetapan_jam: 6 },
    identiti: { org: null, penyewa: pendekDid(PENYEWA) },
    kredit: { baki: 5000, masa: null, kos: 41, diukur: "2026-12-17" },
    terakhir: null,
    operator: { bilangan: 0, did: [], panggilan: null },
    pemilikan: null, alat: null, semak: null, pantau: null,
  };
}

function baris(seq: number, actor: string, extra: Partial<Aktiviti> = {}): Aktiviti {
  return { seq_no: seq, timestamp_ms: Date.parse("2026-12-18T11:00:00.250Z") + seq * 1000, actor,
    contract: "z:tenant:tabir-cf", function: "cf-baca", outcome: "success", ...extra };
}

describe("pilihResit", () => {
  it("keeps the agents' calls only, newest first, without account labels or custom fields", () => {
    const log = [
      baris(1, PENGAWAL, { custom: { akaun: "label-akaun" } }),
      baris(3, PENYEWA, { function: "org-activity-count" }),
      baris(2, PENGAWAL, { outcome: "denied" }),
    ];
    const r = pilihResit(data(), log, 5);
    expect(r.map((x) => x.seq_no)).toEqual([2, 1]);
    expect(r[0]).toEqual({ seq_no: 2, masa: "2026-12-18T11:00:02Z", peranan: "pengawal", did: pendekDid(PENGAWAL), fungsi: "cf-baca", hasil: "denied" });
    expect(JSON.stringify(r)).not.toContain("label-akaun");
    expect(JSON.stringify(r)).not.toContain("tabir-cf");
  });

  it("stops at n", () => {
    expect(pilihResit(data(), [baris(1, PENGAWAL), baris(2, PENGAWAL), baris(3, PENGAWAL)], 2).map((x) => x.seq_no)).toEqual([3, 2]);
  });
});

describe("babakVideo", () => {
  it("adds up the published counts", () => {
    const b = babakVideo(data(), [baris(1, PENGAWAL)], 4);
    expect(b.angka).toEqual({ zon: 7, akaun: 2, ejen: 2, panggilan: 32, hari_ini: 20, dinafikan: 3, kos: 41, baki: 5000, dns_minit: 60 });
  });

  it("has no call totals when the activity log was unavailable", () => {
    const b = babakVideo({ ...data(), guna: null }, [], 4);
    expect(b.angka.panggilan).toBeNull();
    expect(b.angka.hari_ini).toBeNull();
  });

  it("refuses a hostname or a zone name anywhere in the scene data", () => {
    expect(() => babakVideo(data(), [baris(1, PENGAWAL, { function: "read shop.example.com" })], 4)).toThrow(PapanBocor);
    expect(() => babakVideo({ ...data(), identiti: { org: "zonsaya", penyewa: null } }, [], 4, ["zonsaya"])).toThrow(PapanBocor);
  });
});

describe("jalanVideo", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "tabir-video-"));
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  it("writes the scene file, and writes nothing when the guard refuses", () => {
    writeFileSync(join(dir, "data.json"), JSON.stringify(data()));
    writeFileSync(join(dir, "log.json"), JSON.stringify([baris(1, PENGAWAL)]));
    const argv = ["--data", join(dir, "data.json"), "--log", join(dir, "log.json"), "--keluar", join(dir, "babak.json")];
    expect(jalanVideo(argv, {})).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, "babak.json"), "utf8")).resit).toHaveLength(1);

    writeFileSync(join(dir, "log.json"), JSON.stringify([baris(1, PENGAWAL, { outcome: "10.0.0.1" })]));
    expect(jalanVideo([...argv.slice(0, 5), join(dir, "lain.json")], {})).toBe(1);
    expect(() => readFileSync(join(dir, "lain.json"))).toThrow();
  });

  it("prints usage without the three paths", () => {
    expect(jalanVideo(["--data", "x"], {})).toBe(2);
  });
});
