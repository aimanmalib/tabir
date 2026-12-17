// Live Terminal 3 testnet checks. Skipped unless TABIR_INTEGRASI=1 and the
// tenant key exists: each run spends real credits, so it runs by hand when
// the Terminal 3 code changes, never from CI or a loop.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KontrakRalat, KreditRalat } from "../../cli/src/klien.ts";
import { muat } from "../../cli/src/konfig.ts";
import { bacaRekod } from "../../cli/src/rekod.ts";
import { T3nKlien } from "../../cli/src/t3n.ts";

const k = muat(process.env);
const hidup = process.env.TABIR_INTEGRASI === "1" && existsSync(k.penyewa.kunci_fail);

describe.skipIf(!hidup)("Terminal 3 testnet (live)", () => {
  it("lets the pengawal agent reach cf-baca and shows the call in the org activity log", async () => {
    const klien = new T3nKlien(k);
    const mula = Date.now() - 60_000;
    try {
      const r = await klien.cfBaca(k.pengawal.agen, { akaun: k.akaun[0] ?? "utama", laluan: "zones", query: { per_page: "1" } });
      expect(r.success).toBe(true);
    } catch (e) {
      // Refusals come back by name: an unsealed account from the contract, or
      // an agent out of credit from the node's metering (no credit spent).
      if (e instanceof KreditRalat) {
        expect(e.perlu).toBeGreaterThan(0);
      } else {
        expect(e).toBeInstanceOf(KontrakRalat);
        expect((e as KontrakRalat).kod).toBe("account_not_sealed");
      }
    }
    const log = await klien.log(mula, 50);
    const rekod = bacaRekod(k.t3.rekod_fail);
    expect(rekod.penyewa_did).toMatch(/^did:t3n:/);
    expect(log.some((e) => e.function === "cf-baca" && e.actor !== rekod.penyewa_did)).toBe(true);
    // Terminal 3's own count for today covers at least the calls the log shows for the window.
    const hari = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
    const kiraan = await klien.kiraAktiviti(hari, hari + 86_400_000);
    expect(kiraan).toBeGreaterThanOrEqual(log.filter((e) => e.actor !== rekod.penyewa_did && e.timestamp_ms >= hari).length);
  }, 180_000);
});
