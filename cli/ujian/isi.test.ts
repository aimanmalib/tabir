// A `tabir cf` read inside a siasat triage session tops an empty agent up once from the tenant, never below henti_baki.
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { penterjemah } from "../src/bahasa.ts";
import { KreditRalat, type T3Klien } from "../src/klien.ts";
import { muat } from "../src/konfig.ts";
import { klienPerintah } from "../src/main.ts";

function palsu(baki: number, gagalKali = 1) {
  const jejak = { baca: 0, isi: [] as number[], bakiDibaca: 0 };
  const klien = {
    async cfBaca(agen: string) {
      jejak.baca++;
      if (jejak.baca <= gagalKali) throw new KreditRalat(agen, 10000, 0);
      return { ok: true };
    },
    async isiDana(_agen: string, jumlah: number) {
      jejak.isi.push(jumlah);
    },
    async bakiPenyewa() {
      jejak.bakiDibaca++;
      return baki;
    },
  } as unknown as T3Klien;
  return { klien, jejak };
}

const k = muat({ HOME: tmpdir(), TABIR_KONFIG: "/nonexistent" });
const SIASAT = { TABIR_AGEN_KUNCI: k.siasat.agen };

function bina(klien: T3Klien, env: NodeJS.ProcessEnv, sub = "dns") {
  const ralat: string[] = [];
  const w = klienPerintah(klien, k, env, "cf", sub, { t: penterjemah("en"), tulisRalat: (s) => ralat.push(s), tidur: async () => {} });
  return { w, ralat };
}

const INPUT = { akaun: "a", laluan: "zones", peranan: "siasat" };

describe("siasat session tops up its own agent", () => {
  it("tops up once with dana.isi, retries the read and says so on stderr", async () => {
    const { klien, jejak } = palsu(k.dana.henti_baki + k.dana.isi + 1);
    const { w, ralat } = bina(klien, SIASAT);
    await expect(w.cfBaca("siasat", INPUT)).resolves.toEqual({ ok: true });
    expect(jejak).toEqual({ baca: 2, isi: [k.dana.isi], bakiDibaca: 1 });
    expect(ralat.join("\n")).toContain(k.siasat.agen);
  });

  it("does not read the tenant balance when the agent has credit", async () => {
    const { klien, jejak } = palsu(10 ** 9, 0);
    await bina(klien, SIASAT).w.cfBaca("siasat", INPUT);
    expect(jejak).toEqual({ baca: 1, isi: [], bakiDibaca: 0 });
  });

  it("tops up at most once per command", async () => {
    const { klien, jejak } = palsu(10 ** 9, 2);
    await expect(bina(klien, SIASAT).w.cfBaca("siasat", INPUT)).rejects.toBeInstanceOf(KreditRalat);
    expect(jejak.isi).toHaveLength(1);
  });

  it("never takes the tenant below henti_baki", async () => {
    const { klien, jejak } = palsu(k.dana.henti_baki + k.dana.isi - 1);
    await expect(bina(klien, SIASAT).w.cfBaca("siasat", INPUT)).rejects.toBeInstanceOf(KreditRalat);
    expect(jejak.isi).toEqual([]);
  });

  it("leaves other agents, purge and a switched-off setting alone", async () => {
    for (const [env, sub, kk] of [
      [{}, "dns", k],
      [{ TABIR_AGEN_KUNCI: "interaktif" }, "dns", k],
      [SIASAT, "purge", k],
    ] as const) {
      const { klien } = palsu(10 ** 9);
      expect(klienPerintah(klien, kk, env, "cf", sub, { t: penterjemah("en"), tulisRalat: () => {}, tidur: async () => {} })).toBe(klien);
    }
    const mati = { ...k, siasat: { ...k.siasat, isi_sendiri: false } };
    const { klien } = palsu(10 ** 9);
    expect(klienPerintah(klien, mati, SIASAT, "cf", "dns", { t: penterjemah("en"), tulisRalat: () => {}, tidur: async () => {} })).toBe(klien);
  });
});
