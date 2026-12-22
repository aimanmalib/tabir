// `tabir operator`: fund an outside operator who asked in writing (ADR-0020).
// An operator runs Tabir in their own Terminal 3 tenant with their own sealed
// Cloudflare token; joining our org only lets the tenant send them credits.
// The record keeps DID, time, credits, the written request and the ledger
// sequence number. It never holds a token or a key.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Konfig } from "./konfig.ts";
import { cetak, pendekDid, type Konteks } from "./konteks.ts";
import { TabirRalat } from "./klien.ts";
import { bacaRekod } from "./rekod.ts";
import { didAgen, senaraiEjen } from "./sedia.ts";

/** One line of `<state>/operator.jsonl`. */
export interface RekodOperator {
  did: string;
  masa: string;
  kredit: number;
  permintaan: string;
  seq_no: number;
}

const BENTUK_DID = /^did:t3n:[0-9a-f]{40}$/;
/** A written request: a link or a short reference (message id), one line, no spaces. */
const BENTUK_PERMINTAAN = /^[^\s<>"']{3,300}$/;

export const failOperator = (k: Pick<Konfig, "state">): string => join(k.state, "operator.jsonl");

/** Recorded operators, oldest first; an empty list when the file does not exist yet. */
export function bacaOperator(fail: string): RekodOperator[] {
  if (!existsSync(fail)) return [];
  return readFileSync(fail, "utf8").split("\n").filter((x) => x.trim())
    .map((x) => JSON.parse(x) as RekodOperator)
    .filter((r) => typeof r.did === "string" && BENTUK_DID.test(r.did));
}

/** DIDs that are ours: tenant, organisation and every configured agent. An operator is never one of them. */
export function didSendiri(k: Pick<Konfig, "penyewa" | "t3" | "agen" | "semak">): Set<string> {
  const r = bacaRekod(k.t3.rekod_fail);
  const semua = [k.penyewa.did, r.penyewa_did, r.org_did, didAgen(join(k.agen.folder, `${k.semak.agen}.json`)), ...senaraiEjen(k).map((e) => e.did)];
  return new Set(semua.filter((d): d is string => !!d).map((d) => d.toLowerCase()));
}

/** Everything that must hold before any Terminal 3 call. Returns the DID in its lower-case wire form. */
export function sahkanTambah(
  k: Pick<Konfig, "penyewa" | "t3" | "agen" | "semak" | "operator" | "periksa">, did: string, permintaan: string | undefined,
  kredit: number, ada: RekodOperator[],
): string {
  const d = did.trim().toLowerCase();
  if (!BENTUK_DID.test(d)) throw new TabirRalat("operator.did_salah", { did }, 2);
  const p = (permintaan ?? "").trim();
  if (!p) throw new TabirRalat("operator.permintaan_wajib", {}, 2);
  if (!BENTUK_PERMINTAAN.test(p) || k.periksa.corak.some((c) => new RegExp(c).test(p))) {
    throw new TabirRalat("operator.permintaan_salah", {}, 2);
  }
  if (didSendiri(k).has(d)) throw new TabirRalat("operator.did_sendiri", { did: d }, 2);
  if (ada.some((r) => r.did === d)) throw new TabirRalat("operator.did_ada", { did: d }, 2);
  if (kredit > k.operator.had_kredit) {
    throw new TabirRalat("operator.kredit_had", { kredit, had: k.operator.had_kredit }, 2);
  }
  if (ada.length >= k.operator.had_bilangan) {
    throw new TabirRalat("operator.bilangan_had", { had: k.operator.had_bilangan }, 2);
  }
  return d;
}

export async function perintahOperatorTambah(
  kx: Konteks, did: string, permintaan: string | undefined, kredit: number, cuba: boolean,
): Promise<void> {
  const fail = failOperator(kx.k);
  const ada = bacaOperator(fail);
  const d = sahkanTambah(kx.k, did, permintaan, kredit, ada);
  const p = (permintaan ?? "").trim();
  const keluar = { did: pendekDid(d), kredit, permintaan: p };
  if (cuba) {
    cetak(kx, ["did", "kredit", "tindakan"], [{ ...keluar, tindakan: kx.t("operator.akan_tambah") }], { ...keluar, cuba: true });
    return;
  }
  // Never let one operator take the tenant below the floor the watcher stops at.
  const baki = await kx.klien.bakiPenyewa();
  if (baki - kredit < kx.k.dana.henti_baki) {
    throw new TabirRalat("operator.baki_rendah", { baki: Math.floor(baki), kredit, lantai: kx.k.dana.henti_baki });
  }
  const { seq_no } = await kx.klien.tambahOperator(d, kredit, kx.k.operator.nota);
  const rekod: RekodOperator = { did: d, masa: new Date(kx.sekarang()).toISOString(), kredit, permintaan: p, seq_no };
  mkdirSync(dirname(fail), { recursive: true, mode: 0o700 });
  appendFileSync(fail, JSON.stringify(rekod) + "\n", { mode: 0o600 });
  cetak(kx, ["did", "kredit", "tindakan"], [{ ...keluar, tindakan: kx.t("operator.ditambah", { seq: seq_no }) }], rekod);
}

export function perintahOperatorSenarai(kx: Konteks): void {
  const ada = bacaOperator(failOperator(kx.k));
  cetak(kx, ["did", "masa", "kredit", "permintaan"], ada.map((r) => ({ ...r, did: kx.json ? r.did : pendekDid(r.did) })), ada);
}
