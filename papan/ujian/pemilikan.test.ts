// Zones by owner (P8a): no owner list = no line; a valid list = counts over the zones the watcher read, with zones it
// does not name counted as not classified; a list naming zones the watcher does not read, or the wrong shape, = no line.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { janaHalaman, janaKeluaran } from "../src/jana.ts";
import { kumpul, type Sumber } from "../src/model.ts";
import { nilaiPemilikan, zonDibaca } from "../src/pemilikan.ts";

const CONTOH = new URL("../../contoh/papan-sumber.json", import.meta.url);
const id = (c: string) => c.repeat(32);
const [A, B, C, D] = [id("a"), id("b"), id("c"), id("d")];
const sumber = (zonDibaca?: string[] | null): Sumber => ({ ...(JSON.parse(readFileSync(CONTOH, "utf8")) as Sumber), zonDibaca });
const konfig = (pemilikan?: unknown) => ({ papan: { hari: 14, pautan_repo: "https://github.com/example/tabir", ...(pemilikan === undefined ? {} : { pemilikan }) } });
const SENARAI = { sumber: "owner-list.json klien[]", zon: { [A]: "sendiri", [B]: "sendiri", [C]: "klien" } };
const muka = (s: Sumber, k: ReturnType<typeof konfig>) => {
  const m = Object.fromEntries(janaHalaman(s, k).map((h) => [h.fail, h.html]));
  return [m["index.html"] ?? "", m["ms/index.html"] ?? ""];
};

describe("zones by owner", () => {
  it("shows no line and no counts without an owner list", () => {
    expect(kumpul(sumber([A, B, C]), 14).pemilikan).toBeNull();
    for (const html of muka(sumber([A, B, C]), konfig())) {
      expect(html).not.toContain("Zones by owner");
      expect(html).not.toContain("Zon ikut pemilik");
    }
  });

  it("counts own projects and client businesses over the zones read, in both languages", () => {
    expect(kumpul(sumber([A, B, C]), 14, undefined, SENARAI).pemilikan).toEqual({ sendiri: 2, klien: 1, tidak_dikelas: 0 });
    const [en, ms] = muka(sumber([A, B, C]), konfig(SENARAI));
    expect(en).toContain("Zones by owner: 2 own projects · 1 client businesses.");
    expect(en).not.toContain("not yet classified");
    expect(ms).toContain("Zon ikut pemilik: 2 projek sendiri · 1 perniagaan klien.");
    // Counts only: no zone id reaches a page.
    for (const html of [en, ms]) for (const z of [A, B, C]) expect(html).not.toContain(z);
  });

  it("counts a zone the list does not name as not classified instead of dropping it", () => {
    expect(kumpul(sumber([A, B, C, D]), 14, undefined, SENARAI).pemilikan).toEqual({ sendiri: 2, klien: 1, tidak_dikelas: 1 });
    const [en, ms] = muka(sumber([A, B, C, D]), konfig(SENARAI));
    expect(en).toContain("1 not yet classified.");
    expect(ms).toContain("1 belum dikelaskan.");
  });

  it("shows no line when the list names a zone the watcher does not read, and says why", () => {
    expect(nilaiPemilikan([A, B], SENARAI)).toEqual({ kiraan: null, amaran: { jenis: "luar", n: 1 } });
    expect(muka(sumber([A, B]), konfig(SENARAI))[0]).not.toContain("Zones by owner");
  });

  it("shows no line before the watcher has read any zone", () => {
    expect(nilaiPemilikan(undefined, SENARAI)).toEqual({ kiraan: null, amaran: { jenis: "tiada_zon" } });
    expect(nilaiPemilikan([], SENARAI).kiraan).toBeNull();
  });

  it("refuses a list keyed by zone name, an unknown class or a missing source", () => {
    for (const [cfg, medan] of [
      [{ sumber: "x", zon: { "kedai.example": "klien" } }, "papan.pemilikan.zon"],
      [{ sumber: "x", zon: { [A]: "rakan" } }, "papan.pemilikan.zon"],
      [{ sumber: "x", zon: {} }, "papan.pemilikan.zon"],
      [{ sumber: " ", zon: { [A]: "klien" } }, "papan.pemilikan.sumber"],
      [[A], "papan.pemilikan"],
    ] as const) {
      expect(nilaiPemilikan([A], cfg)).toEqual({ kiraan: null, amaran: { jenis: "bentuk", medan } });
    }
  });

  it("puts the three counts, and nothing else of the list, in data.json", () => {
    const data = janaKeluaran(sumber([A, B, C, D]), konfig(SENARAI)).find((f) => f.fail === "data.json");
    const json = String(data?.isi);
    expect(JSON.parse(json).pemilikan).toEqual({ sendiri: 2, klien: 1, tidak_dikelas: 1 });
    expect(json).not.toContain(SENARAI.sumber);
    expect(JSON.parse(String(janaKeluaran(sumber([A]), konfig()).find((f) => f.fail === "data.json")?.isi)).pemilikan).toBeNull();
  });

  it("still refuses to build when a zone name would reach the page", () => {
    const s = sumber([A, B, C]);
    const zon = String((s.sejarah ?? []).find((b) => typeof b.zon === "string")?.zon);
    s.ejen = [...s.ejen, { peranan: zon, did: s.ejen[0]!.did }];
    expect(() => janaHalaman(s, konfig(SENARAI))).toThrow(/zon found/);
  });
});

describe("zones the watcher read", () => {
  let dir = "";
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const asas = (zon_id: string, dikemas: string) =>
    writeFileSync(join(dir, "asas", `${zon_id}.json`), JSON.stringify({ zon_id, zon: "kedai.example", akaun: "utama", dikemas, rekod: [] }));

  it("are the baselines stamped with the last complete DNS run, ids only", () => {
    dir = mkdtempSync(join(tmpdir(), "tabir-pemilikan-"));
    expect(zonDibaca(dir)).toBeNull();
    mkdirSync(join(dir, "asas"));
    asas(A, "2026-12-21T10:00:00.000Z");
    asas(B, "2026-12-21T10:00:00.000Z");
    asas(C, "2026-12-01T10:00:00.000Z"); // a zone no longer listed keeps its old baseline
    expect(zonDibaca(dir)).toBeNull(); // no complete run recorded yet
    writeFileSync(join(dir, "pengawal.json"), JSON.stringify({ dns_terakhir: "2026-12-21T10:00:00.000Z" }));
    expect(zonDibaca(dir)).toEqual([A, B]);
  });
});
