// Terminal 3 client over the official SDK. The trust anchor always comes from
// fetchTrustedManifest(); the SDK's unverified-server escape hatch is never used.
// Keys are read from files at call time and passed straight to the SDK signer;
// they are never logged, echoed or written anywhere.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { T3nClient } from "@terminal3/t3n-sdk";
import type { Konfig } from "./konfig.ts";
import { bacaRekod, didPenyewa, namaKanonik } from "./rekod.ts";
import {
  KontrakRalat, KreditRalat, TabirRalat,
  type Aktiviti, type BacaInput, type Baki, type CfRespons, type HalamanAktiviti, type HasilLog, type PilihanLog,
  type PurgeInput, type SemakInput, type SemakRespons, type T3Klien,
} from "./klien.ts";

/** Most rows Terminal 3 returns in one activity-log page. */
const HALAMAN_MAKS = 1000;

/**
 * Walk the activity log page by page, newest first, until the window ends
 * (`next_seq` null), `had` rows are in or `halamanMaks` pages were read. A
 * short or empty page with a live cursor is normal (the node caps how much it
 * decrypts per call), so only the cursor ends the walk. A cursor that does not
 * move down also ends it, so a misbehaving node cannot hold the caller in a
 * loop. Any stop other than the cursor ending is reported as `terpotong`.
 */
export async function semuaHalaman(
  ambil: (sebelum: number | undefined, had: number) => Promise<HalamanAktiviti>,
  had: number,
  halamanMaks: number = Infinity,
): Promise<HasilLog> {
  const entri: Aktiviti[] = [];
  let sebelum: number | undefined;
  for (let halaman = 0; ; ) {
    const h = await ambil(sebelum, Math.min(HALAMAN_MAKS, had - entri.length));
    halaman++;
    const muat = h.entri.slice(0, had - entri.length);
    entri.push(...muat);
    if (h.next_seq === null) return { entri, terpotong: muat.length < h.entri.length };
    if ((sebelum !== undefined && h.next_seq >= sebelum) || entri.length >= had || halaman >= halamanMaks) {
      return { entri, terpotong: true };
    }
    sebelum = h.next_seq;
  }
}

function didOrg(k: Konfig): string {
  const did = bacaRekod(k.t3.rekod_fail).org_did;
  if (!did) throw new TabirRalat("ralat.tiada_did_org", { fail: k.t3.rekod_fail });
  return did;
}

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
  const status = typeof e === "object" && e !== null && "status" in e ? Number((e as { status: unknown }).status) : 0;
  if (status === 401 || status === 403 || /denied|not granted|forbidden|unauthori[sz]ed/i.test(mesej)) {
    throw new TabirRalat("ralat.dinafikan_t3", { mesej });
  }
  throw new TabirRalat("ralat.t3", { mesej });
}

/** Longest contract error text kept from a refused call. */
const HAD_RALAT = 300;

/**
 * Pull a contract-authored `"<code>: <detail>"` out of a non-2xx error body.
 * Anything else (platform errors, HTML, unknown shapes) is ignored, the API
 * key is cut out first, and the result is capped.
 */
export function kodDariBadan(badan: string, kunci: string): string | undefined {
  let teks = badan;
  if (kunci) teks = teks.split(kunci).join("[key]");
  let v: unknown;
  try {
    v = JSON.parse(teks);
  } catch {
    return undefined;
  }
  if (typeof v !== "object" || v === null) return undefined;
  const o = v as Record<string, unknown>;
  for (const calon of [o.detail, o.error, o.message]) {
    if (typeof calon !== "string") continue;
    // Contract codes are snake_case with at least one underscore, so a wrapper
    // prefix such as "contract error: " is skipped.
    const m = /(?:^|[^a-z_])([a-z]+(?:_[a-z]+)+)(?:: ([^\n]*))?$/.exec(calon.trim());
    if (m) return m[2] === undefined ? m[1] : `${m[1]}: ${m[2].slice(0, HAD_RALAT)}`;
  }
  return undefined;
}

/** Base units in one credit (the SDK's BASE_UNITS_PER_TOKEN). */
const UNIT_SEKREDIT = 1_000_000;

/**
 * The node's metering refusal, `InsufficientCredit (account=<hex>, required=<n>,
 * available=<n>)` in base units, found anywhere in a refused body. Returns
 * whole credits; the account id is not kept.
 */
export function kreditDariBadan(badan: string): { perlu: number; ada: number } | undefined {
  const m = /InsufficientCredit \(account=[0-9a-f]{40}, required=(\d+), available=(\d+)\)/i.exec(badan);
  if (!m?.[1] || !m[2]) return undefined;
  return { perlu: Number(m[1]) / UNIT_SEKREDIT, ada: Number(m[2]) / UNIT_SEKREDIT };
}

interface RalatDitangkap {
  mesej?: string;
  kredit?: { perlu: number; ada: number };
}

type Fetch = typeof fetch;
function tangkapRalat(kunci: string, ke: RalatDitangkap): Fetch {
  return async (input, init) => {
    const r = await fetch(input, init);
    if (!r.ok) {
      const badan = await r.clone().text().catch(() => "");
      const kredit = kreditDariBadan(badan);
      if (kredit) ke.kredit = kredit;
      const kod = kodDariBadan(badan, kunci);
      if (kod) ke.mesej = kod;
    }
    return r;
  };
}

/** The two SDK calls an operator needs, as the session exposes them. */
export interface SesiOrg {
  addOrganisationMember(orgDid: string, userDid: string): Promise<void>;
  fundAgent(agentDid: string, amount: number, options?: { note?: string; fromOrg?: string }): Promise<{ seqNo: number }>;
}

/**
 * Membership first, then credits from the org's own balance: `fundAgent` only reaches a member of `fromOrg`.
 * The note is a fixed label from the config; it lands on both parties' ledgers, so it never carries a name.
 */
export async function sambungOperator(
  sesi: SesiOrg, org: string, did: string, unit: number, nota: string,
): Promise<{ seq_no: number }> {
  await sesi.addOrganisationMember(org, did);
  const r = await sesi.fundAgent(did, unit, { note: nota, fromOrg: org });
  return { seq_no: r.seqNo };
}

export class T3nKlien implements T3Klien {
  protected readonly k: Konfig;
  private readonly sesi = new Map<string, Promise<T3nClient>>();

  constructor(k: Konfig) {
    this.k = k;
  }

  protected buka(kunci: string): Promise<T3nClient> {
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

  // Org-owned agents hold an API key, not a signing key: they never open a
  // session and call through the stateless invoke(), acting for the tenant.
  // invoke() drops non-2xx bodies, which also drops the contract's named
  // error; tangkapRalat() recovers only that code, with the key redacted.
  private async kontrak<T>(kontrak: Konfig["kontrak"], agen: string, fungsi: string, input: object): Promise<T> {
    return this.panggil(kontrak, { agen, kunci: () => bacaKunciAgen(this.k, agen).kunci, wakil: true }, fungsi, input);
  }

  /** One call with an agent's key: `wakil` = for the tenant, under its grant; otherwise the agent acts for itself. */
  protected async panggil<T>(
    kontrak: Konfig["kontrak"], p: { agen: string; kunci: () => string; wakil: boolean }, fungsi: string, input: object,
  ): Promise<T> {
    const ralat: RalatDitangkap = {};
    try {
      const sdk = await import("@terminal3/t3n-sdk");
      sdk.setEnvironment(this.k.rangkaian);
      const penyewa = didPenyewa(this.k);
      const apiKey = p.kunci();
      return await sdk.invoke<T>({
        baseUrl: sdk.getNodeUrl(),
        apiKey,
        fetch: tangkapRalat(apiKey, ralat),
        request: {
          contract_id: namaKanonik(penyewa, kontrak.nama),
          contract_version: kontrak.versi,
          function_name: fungsi,
          ...(p.wakil ? { pii_did: penyewa } : {}),
          input: { ...input },
        },
      });
    } catch (e) {
      if (ralat.kredit) throw new KreditRalat(p.agen, ralat.kredit.perlu, ralat.kredit.ada);
      if (ralat.mesej) throw new KontrakRalat(ralat.mesej);
      terjemahRalat(e);
    }
  }

  cfBaca(agen: string, input: BacaInput): Promise<CfRespons> {
    return this.kontrak(this.k.kontrak, agen, "cf-baca", input);
  }

  cfPurge(agen: string, input: PurgeInput): Promise<CfRespons> {
    return this.kontrak(this.k.kontrak, agen, "cf-purge-url", input);
  }

  semakDomain(input: SemakInput): Promise<SemakRespons> {
    const s = this.k.semak;
    return this.kontrak(s.kontrak, s.agen, s.fungsi, input);
  }

  async log(dariMs: number, had: number, pilihan: PilihanLog = {}): Promise<HasilLog> {
    try {
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      return await semuaHalaman(async (sebelum, limit) => {
        const r = await klien.getActivityLog({
          from_ms: dariMs, limit,
          ...(pilihan.hinggaMs === undefined ? {} : { to_ms: pilihan.hinggaMs }),
          ...(sebelum === undefined ? {} : { before_seq: sebelum }),
          ...(pilihan.ejenSahaja ? { caller_type: "agent" as const } : {}),
        });
        return {
          next_seq: r.next_seq ?? null,
          entri: r.entries.map((e) => ({
            seq_no: e.seq_no, timestamp_ms: e.timestamp_ms, actor: e.actor, contract: e.contract,
            function: e.function, outcome: String(e.outcome), caller_type: String(e.caller_type),
            ...(e.custom ? { custom: e.custom } : {}),
          })),
        };
      }, had, pilihan.halamanMaks);
    } catch (e) {
      terjemahRalat(e);
    }
  }

  async kiraAktiviti(dariMs: number, hinggaMs: number): Promise<number> {
    try {
      const sdk = await import("@terminal3/t3n-sdk");
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      const guna = sdk.createUsageReportClientFromSession(klien, sdk.getNodeUrl());
      return await guna.getOrgActivityCountForWindow(didOrg(this.k), dariMs, hinggaMs);
    } catch (e) {
      terjemahRalat(e);
    }
  }

  async meteraiRahsia(nama: string, nilai: string): Promise<void> {
    try {
      const sdk = await import("@terminal3/t3n-sdk");
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      const penyewa = new sdk.TenantClient({ t3n: klien, baseUrl: sdk.getNodeUrl(), tenantDid: didPenyewa(this.k) });
      await penyewa.maps.entrySet("secrets", nama, nilai);
    } catch (e) {
      terjemahRalat(e);
    }
  }

  // The tenant may read its own credit row (token.get-balance, base units).
  async bakiPenyewa(): Promise<number> {
    try {
      const sdk = await import("@terminal3/t3n-sdk");
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      const r = await klien.getBalance();
      return r.available / sdk.BASE_UNITS_PER_TOKEN;
    } catch (e) {
      terjemahRalat(e);
    }
  }

  // Terminal 3 has no call that reads another DID's balance, so agent
  // balances cannot be listed; `tabir dana --agen <name>` tops one up.
  async baki(): Promise<Baki[]> {
    throw new TabirRalat("ralat.baki_ejen_tiada");
  }

  async isiDana(agen: string, jumlah: number): Promise<void> {
    try {
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      const sdk = await import("@terminal3/t3n-sdk");
      await klien.fundAgent(bacaKunciAgen(this.k, agen).did, sdk.toBaseUnits(jumlah), { note: "tabir dana" });
    } catch (e) {
      terjemahRalat(e);
    }
  }

  async tambahOperator(did: string, kredit: number, nota: string): Promise<{ seq_no: number }> {
    try {
      const klien = await this.buka(bacaKunciPenyewa(this.k));
      const sdk = await import("@terminal3/t3n-sdk");
      return await sambungOperator(klien, didOrg(this.k), did, sdk.toBaseUnits(kredit), nota);
    } catch (e) {
      terjemahRalat(e);
    }
  }
}
