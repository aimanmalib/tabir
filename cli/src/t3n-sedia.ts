// Terminal 3 setup calls for `tabir init --t3`, over the official SDK and the
// tenant key. Agent API keys come back from createAgent once; sedia.ts writes
// them to 0600 files and nothing here logs or returns them anywhere else.
import { readFileSync } from "node:fs";
import type { T3nClient } from "@terminal3/t3n-sdk";
import { TabirRalat } from "./klien.ts";
import { didPenyewa } from "./rekod.ts";
import type { Geran, PenyediaT3 } from "./sedia.ts";
import { T3nKlien, terjemahRalat } from "./t3n.ts";

const SUDAH_DIDAFTAR = /not higher than current version|already registered/i;
const PETA_ADA = /already.?exists/i;

export class T3nPenyedia extends T3nKlien implements PenyediaT3 {
  private sdk() {
    return import("@terminal3/t3n-sdk");
  }

  private kunci(): string {
    try {
      const v = readFileSync(this.k.penyewa.kunci_fail, "utf8").trim();
      if (v) return v;
    } catch {
      // fall through
    }
    throw new TabirRalat("ralat.tiada_kunci_penyewa", { fail: this.k.penyewa.kunci_fail });
  }

  private async cuba<T>(f: (klien: T3nClient) => Promise<T>): Promise<T> {
    try {
      return await f(await this.buka(this.kunci()));
    } catch (e) {
      terjemahRalat(e);
    }
  }

  private async penyewa() {
    const sdk = await this.sdk();
    const klien = await this.buka(this.kunci());
    return new sdk.TenantClient({ t3n: klien, baseUrl: sdk.getNodeUrl(), tenantDid: didPenyewa(this.k) });
  }

  /** Read back from the authenticated session, never derived from the key. */
  penyewaDid(): Promise<string> {
    return this.cuba(async (klien) => {
      const did = klien.getDid();
      if (!did) throw new TabirRalat("ralat.tiada_did_penyewa", { fail: this.k.t3.rekod_fail });
      return did.value;
    });
  }

  orgSaya(): Promise<string[]> {
    return this.cuba(async (klien) => (await klien.myOrgs()).map((d) => d.value));
  }

  ciptaOrg(nama: string): Promise<string> {
    return this.cuba(async (klien) => (await klien.createOrganisation(nama)).value);
  }

  async daftarKontrak(tail: string, versi: string, wasm: Uint8Array): Promise<{ id?: number }> {
    try {
      const r = await (await this.penyewa()).contracts.register({ tail, version: versi, wasm });
      return { id: r.contract_id };
    } catch (e) {
      if (SUDAH_DIDAFTAR.test(e instanceof Error ? e.message : String(e))) return {};
      terjemahRalat(e);
    }
  }

  async sediaPeta(tail: string, id: number): Promise<"dicipta" | "dikemas"> {
    const acl = { writers: { only: [id] }, readers: { only: [id] } };
    try {
      const t = await this.penyewa();
      try {
        await t.maps.create({ tail, visibility: "private", ...acl });
        return "dicipta";
      } catch (e) {
        if (!PETA_ADA.test(e instanceof Error ? e.message : String(e))) throw e;
        await t.maps.update(tail, acl);
        return "dikemas";
      }
    } catch (e) {
      terjemahRalat(e);
    }
  }

  ciptaAgen(org: string, nama: string): Promise<{ did: string; kunci: string; key_id: string }> {
    return this.cuba(async (klien) => {
      const a = await klien.createAgent(org, nama);
      return { did: a.agentDid.value, kunci: a.apiKey, key_id: a.keyId };
    });
  }

  danaAgen(did: string, kredit: number): Promise<void> {
    return this.cuba(async (klien) => {
      const sdk = await this.sdk();
      await klien.fundAgent(did, sdk.toBaseUnits(kredit), { note: "tabir init" });
    });
  }

  geran(baris: Geran[]): Promise<void> {
    return this.cuba(async (klien) => {
      if (baris.length) await klien.updateMemberDelegation(baris);
    });
  }

  bakiPenyewa(): Promise<number> {
    return this.cuba(async (klien) => {
      const sdk = await this.sdk();
      return (await klien.getBalance()).available / sdk.BASE_UNITS_PER_TOKEN;
    });
  }
}
