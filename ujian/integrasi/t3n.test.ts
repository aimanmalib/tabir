// Live Terminal 3 testnet checks. Skipped unless TABIR_INTEGRASI=1 and the
// tenant key exists: each run spends real credits, so it runs by hand when
// the Terminal 3 code changes, never from CI or a loop.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KontrakRalat } from "../../cli/src/klien.ts";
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
      // Before the owner seals a token the contract answers by name, not with a refusal.
      expect(e).toBeInstanceOf(KontrakRalat);
      expect((e as KontrakRalat).kod).toBe("account_not_sealed");
    }
    const log = await klien.log(mula, 50);
    const rekod = bacaRekod(k.t3.rekod_fail);
    expect(rekod.penyewa_did).toMatch(/^did:t3n:/);
    expect(log.some((e) => e.function === "cf-baca" && e.actor !== rekod.penyewa_did)).toBe(true);
  }, 120_000);
});
