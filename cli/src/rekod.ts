// What `tabir init --t3` set up on Terminal 3: tenant DID (read back from the
// session, never derived), organisation DID, and the registered contract.
// Kept in the config folder (0600). It holds DIDs and ids only, never a key.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Konfig } from "./konfig.ts";
import { TabirRalat } from "./klien.ts";

export interface RekodT3 {
  penyewa_did?: string;
  org_did?: string;
  kontrak?: { nama: string; versi: string; id?: number };
  peta?: Record<string, number>;
  geran_masa?: string;
  /** Public domain check: its contract, the one transfer to its agent, and when its grant was written. */
  semak?: { kontrak?: RekodT3["kontrak"]; dana?: number; geran_masa?: string };
}

export function bacaRekod(fail: string): RekodT3 {
  return existsSync(fail) ? (JSON.parse(readFileSync(fail, "utf8")) as RekodT3) : {};
}

export function tulisRekod(fail: string, r: RekodT3): void {
  mkdirSync(dirname(fail), { recursive: true, mode: 0o700 });
  const sementara = `${fail}.${process.pid}.tmp`;
  writeFileSync(sementara, JSON.stringify(r, null, 2) + "\n", { mode: 0o600 });
  renameSync(sementara, fail);
}

/** Tenant DID: the config value when set, else the one `init --t3` read from the session. */
export function didPenyewa(k: Konfig): string {
  const did = k.penyewa.did || bacaRekod(k.t3.rekod_fail).penyewa_did || "";
  if (!did) throw new TabirRalat("ralat.tiada_did_penyewa", { fail: k.t3.rekod_fail });
  return did;
}

/** `z:<tenant hex>:<tail>`, the canonical contract name grants and calls use. */
export function namaKanonik(did: string, tail: string): string {
  return `z:${did.replace(/^did:t3n:/, "")}:${tail}`;
}
