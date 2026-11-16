import { describe, expect, it } from "vitest";
import { BAHASA, muatKamus, penterjemah, pilihBahasa } from "../src/bahasa.ts";

const pemegang = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("language files", () => {
  const [en, ms] = BAHASA.map(muatKamus) as [Record<string, string>, Record<string, string>];

  it("have the same keys", () => {
    expect(Object.keys(ms).sort()).toEqual(Object.keys(en).sort());
  });

  it("have no empty strings and the same placeholders per key", () => {
    for (const k of Object.keys(en)) {
      expect(en[k], k).not.toBe("");
      expect(ms[k], k).not.toBe("");
      expect(pemegang(ms[k] ?? ""), k).toEqual(pemegang(en[k] ?? ""));
    }
  });

  it("defaults to English and switches with TABIR_BAHASA=ms", () => {
    expect(pilihBahasa({})).toBe("en");
    expect(pilihBahasa({ TABIR_BAHASA: "ms" })).toBe("ms");
    expect(penterjemah("ms")("umum.ya")).toBe(ms["umum.ya"]);
    expect(penterjemah("en")("ralat.nombor", { pilihan: "--jam", nilai: "x" })).toContain("--jam");
  });
});
