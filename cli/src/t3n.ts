// Terminal 3 client over the official SDK. The trust anchor always comes from
// fetchTrustedManifest(); the SDK's unverified-server escape hatch is never used.
// Keys are read from files at call time and passed straight to the SDK signer;
// they are never logged, echoed or written anywhere.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { T3nClient } from "@terminal3/t3n-sdk";
import type { Konfig } from "./konfig.ts";
import {
  KontrakRalat, TabirRalat,
  type Aktiviti, type BacaInput, type Baki, type CfRespons, type PurgeInput, type T3Klien,
} from "./klien.ts";

interface KunciAgen {
  did: string;
  kunci: string;
}

const KOD_KONTRAK = /^[a-z_]+(?::\s.*)?$/s;

function bacaKunciAgen(k: Konfig, agen: string): KunciAgen {
  const fail = join(k.agen.folder, `${agen}.json`);
  try {
    const v = JSON.parse(readFileSync(fail, "utf8")) as Partial<KunciAgen>;
    if (typeof v.did === "string" && typeof v.kunci === "string" && v.kunci) return { did: v.did, kunci: v.kunci };
  } catch {
    // fall through to the named error below
  }
  throw new TabirRalat("ralat.tiada_kunci_agen", { agen, fail });
}

function bacaKunciPenyewa(k: Konfig): string {
  try {
    const v = readFileSync(k.penyewa.kunci_fail, "utf8").trim();
    if (v) return v;
  } catch {
    // fall through
  }
  throw new TabirRalat("ralat.tiada_kunci_penyewa", { fail: k.penyewa.kunci_fail });
}

export function terjemahRalat(e: unknown): never {
  if (e instanceof TabirRalat || e instanceof KontrakRalat) throw e;
  const mesej = e instanceof Error ? e.message : String(e);
  if (KOD_KONTRAK.test(mesej.trim())) throw new KontrakRalat(mesej);
  if (/denied|not granted|forbidden|unauthori[sz]ed/i.test(mesej)) {
    throw new TabirRalat("ralat.dinafikan_t3", { mesej });
  }
  throw new TabirRalat("ralat.t3", { mesej });
}

export class T3nKlien implements T3Klien {
  private readonly k: Konfig;
  private readonly sesi = new Map<string, Promise<T3nClient>>();

  constructor(k: Konfig) {
    this.k = k;
  }

  private buka(kunci: string): Promise<T3nClient> {
    let s = this.sesi.get(kunci);
    if (!s) {
      s = (async () => {
        const sdk = await import("@terminal3/t3n-sdk");
        sdk.setEnvironment(this.k.rangkaian);
        const alamat = sdk.eth_get_address(kunci);
        const klien = new sdk.T3nClient({
          trustAnchor: await sdk.fetchTrustedManifest(this.k.rangkaian),
          wasmComponent: await sdk.loadWasmComponent(),
          handlers: { EthSign: sdk.metamask_sign(alamat, undefined, kunci) },
        });
        await klien.handshake();
        await klien.authenticate(sdk.createEthAuthInput(alamat));
        return klien;
      })();
      this.sesi.set(kunci, s);
    }
    return s;
  }

  private async kontrak(agen: string, fungsi: string, input: object): Promise<CfRespons> {
    try {
      const sdk = await import("@terminal3/t3n-sdk");
      const klien = await this.buka(bacaKunciAgen(this.k, agen).kunci);
      const penyewa = new sdk.TenantClient({ t3n: klien, tenantDid: this.k.penyewa.did });
      return await penyewa.executeBusinessContract<CfRespons>(klien, {
        tenant: this.k.penyewa.did,
        contract: this.k.kontrak.nama,
        functionName: fungsi,
        input: { ...input },
      });
    } catch (e) {
      terjemahRalat(e);
    }
  }

  cfBaca(agen: string, input: BacaInput): Promise<CfRespons> {
    return this.kontrak(agen, "cf-baca", input);
  }

  cfPurge(agen: string, input: PurgeInput): Promise<CfRespons> {
    return this.kontrak(agen, "cf-purge-url", input);
  }

  async log(dariMs: number, had: number): Promise<Aktiviti[]> {
    try {
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      const r = await klien.getActivityLog({ from_ms: dariMs, limit: had });
      return r.entries.map((e) => ({
        seq_no: e.seq_no, timestamp_ms: e.timestamp_ms, actor: e.actor, contract: e.contract,
        function: e.function, outcome: String(e.outcome), ...(e.custom ? { custom: e.custom } : {}),
      }));
    } catch (e) {
      terjemahRalat(e);
    }
  }

  async meteraiRahsia(nama: string, nilai: string): Promise<void> {
    try {
      const sdk = await import("@terminal3/t3n-sdk");
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      const penyewa = new sdk.TenantClient({ t3n: klien, tenantDid: this.k.penyewa.did });
      await penyewa.maps.entrySet("secrets", nama, nilai);
    } catch (e) {
      terjemahRalat(e);
    }
  }

  async baki(agen: string[]): Promise<Baki[]> {
    const keluar: Baki[] = [];
    for (const a of agen) {
      try {
        const kunci = bacaKunciAgen(this.k, a);
        const klien = await this.buka(kunci.kunci);
        const b = await klien.getBalance();
        keluar.push({ agen: a, did: kunci.did, tersedia: b.available });
      } catch (e) {
        terjemahRalat(e);
      }
    }
    return keluar;
  }

  async isiDana(agen: string, jumlah: number): Promise<void> {
    try {
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      await klien.fundAgent(bacaKunciAgen(this.k, agen).did, jumlah, { note: "tabir dana" });
    } catch (e) {
      terjemahRalat(e);
    }
  }
}
