// `tabir init --t3`: set up Terminal 3 for Tabir, safe to run again.
// Each step first checks what already exists, so a second run creates
// nothing new: the org is reused, a registered version is skipped, an agent
// with a key file is kept. Grants are rewritten every run (read-merge-write),
// which also renews them before Terminal 3's default 90-day expiry.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TabirRalat } from "./klien.ts";
import type { Konfig } from "./konfig.ts";
import { cetak, pendekDid, type Konteks } from "./konteks.ts";
import { bacaRekod, namaKanonik, tulisRekod, type RekodT3 } from "./rekod.ts";
import { bacaCincangan } from "./rahsia.ts";

export interface Geran {
  grantee: string;
  contract_id: string;
  function: string;
  scopes: [];
  allowed_hosts: string[];
}

/** The Terminal 3 calls setup needs, all signed with the tenant key. */
export interface PenyediaT3 {
  penyewaDid(): Promise<string>;
  orgSaya(): Promise<string[]>;
  ciptaOrg(nama: string): Promise<string>;
  /** `id` is undefined when this version was already registered. */
  daftarKontrak(tail: string, versi: string, wasm: Uint8Array): Promise<{ id?: number }>;
  /** Create the map, or point an existing one at `id`. */
  sediaPeta(tail: string, id: number): Promise<"dicipta" | "dikemas">;
  ciptaAgen(org: string, nama: string): Promise<{ did: string; kunci: string; key_id: string }>;
  /** Credits in whole units; the client converts to base units. */
  danaAgen(did: string, kredit: number): Promise<void>;
  geran(baris: Geran[]): Promise<void>;
  bakiPenyewa(): Promise<number>;
}

export const WASM_LALAI = fileURLToPath(new URL("../../target/wasm32-wasip2/release/tabir_cf.wasm", import.meta.url));

function tulisKunciAgen(fail: string, isi: object): void {
  const sementara = `${fail}.${process.pid}.tmp`;
  writeFileSync(sementara, JSON.stringify(isi, null, 2) + "\n", { mode: 0o600 });
  chmodSync(sementara, 0o600);
  renameSync(sementara, fail);
}

/** The DID in an agent key file (only the `did` field is returned), or undefined when the file is missing or incomplete. */
export function didAgen(fail: string): string | undefined {
  if (!existsSync(fail)) return undefined;
  const v = JSON.parse(readFileSync(fail, "utf8")) as { did?: unknown; kunci?: unknown };
  return typeof v.did === "string" && typeof v.kunci === "string" && v.kunci ? v.did : undefined;
}

/** Agents with a key file, in configured order. Only the DID is taken from each file. */
export function senaraiEjen(k: Pick<Konfig, "agen">): { peranan: string; did: string }[] {
  return k.agen.nama.flatMap((peranan) => {
    const did = didAgen(join(k.agen.folder, `${peranan}.json`));
    return did ? [{ peranan, did }] : [];
  });
}

/** Grant rows: one per (agent, function). Purge only once a purge token is sealed. */
export function binaGeran(kx: Konteks, kontrak: string, agen: Record<string, string>, adaPurge: boolean): Geran[] {
  const keluar: Geran[] = [];
  for (const [nama, did] of Object.entries(agen)) {
    for (const fungsi of kx.k.t3.geran[nama] ?? []) {
      if (fungsi === kx.k.t3.fungsi_purge && !adaPurge) continue;
      keluar.push({ grantee: did, contract_id: kontrak, function: fungsi, scopes: [], allowed_hosts: [...kx.k.t3.hos] });
    }
  }
  return keluar;
}

/**
 * Register `mahu` unless the record already has that version with its id.
 * Returns the record to keep and whether this run registered it.
 */
export async function pastiKontrak(
  p: PenyediaT3, mahu: Konfig["kontrak"], ada: RekodT3["kontrak"], fail: string,
): Promise<{ rekod: NonNullable<RekodT3["kontrak"]>; baru: boolean }> {
  if (ada?.versi === mahu.versi && ada.id !== undefined) return { rekod: ada, baru: false };
  if (!existsSync(fail)) throw new TabirRalat("ralat.tiada_wasm", { fail });
  const { id } = await p.daftarKontrak(mahu.nama, mahu.versi, readFileSync(fail));
  if (id === undefined && ada?.versi !== mahu.versi) throw new TabirRalat("ralat.versi_tanpa_id", { versi: mahu.versi });
  return { rekod: { nama: mahu.nama, versi: mahu.versi, ...(id !== undefined ? { id } : {}) }, baru: id !== undefined };
}

/** The agent's DID, creating the agent and its 0600 key file on the first run. */
export async function pastiAgen(
  p: PenyediaT3, k: Pick<Konfig, "agen" | "t3">, org: string, nama: string,
): Promise<{ did: string; baru: boolean }> {
  const fail = join(k.agen.folder, `${nama}.json`);
  const ada = didAgen(fail);
  if (ada) return { did: ada, baru: false };
  mkdirSync(k.agen.folder, { recursive: true, mode: 0o700 });
  chmodSync(k.agen.folder, 0o700);
  const baru = await p.ciptaAgen(org, `${k.t3.agen_awalan}${nama}`);
  tulisKunciAgen(fail, { did: baru.did, kunci: baru.kunci, key_id: baru.key_id });
  return { did: baru.did, baru: true };
}

export async function perintahSediaT3(kx: Konteks, p: PenyediaT3): Promise<void> {
  const k = kx.k;
  const r: RekodT3 = bacaRekod(k.t3.rekod_fail);
  const langkah: { langkah: string; hasil: string }[] = [];
  const catat = (l: string, hasil: string, nilai: Record<string, string | number> = {}) =>
    langkah.push({ langkah: kx.t(`sedia.${l}`), hasil: kx.t(`sedia.${hasil}`, nilai) });
  const simpan = () => tulisRekod(k.t3.rekod_fail, r);

  const penyewa = await p.penyewaDid();
  if (k.penyewa.did && k.penyewa.did !== penyewa) {
    throw new TabirRalat("ralat.did_penyewa_beza", { konfig: pendekDid(k.penyewa.did), sesi: pendekDid(penyewa) });
  }
  r.penyewa_did = penyewa;
  simpan();
  catat("penyewa", "ok", { did: pendekDid(penyewa) });

  if (!r.org_did) {
    const ada = await p.orgSaya();
    r.org_did = ada[0] ?? (await p.ciptaOrg(k.t3.org_nama));
    simpan();
    catat("org", ada[0] ? "dipakai" : "dicipta", { nama: pendekDid(r.org_did) });
  } else {
    catat("org", "dipakai", { nama: pendekDid(r.org_did) });
  }
  const org = r.org_did;

  const kontrak = namaKanonik(penyewa, k.kontrak.nama);
  const daftar = await pastiKontrak(p, k.kontrak, r.kontrak, k.t3.wasm || WASM_LALAI);
  r.kontrak = daftar.rekod;
  simpan();
  catat("kontrak", daftar.baru ? "didaftar" : "sudah", { versi: k.kontrak.versi, id: daftar.rekod.id ?? "" });
  const id = r.kontrak?.id;
  if (id !== undefined) {
    r.peta ??= {};
    for (const tail of k.t3.peta) {
      if (r.peta[tail] === id) continue;
      const h = await p.sediaPeta(tail, id);
      r.peta[tail] = id;
      simpan();
      catat("peta", h, { nama: tail });
    }
  }

  const agen: Record<string, string> = {};
  for (const nama of k.agen.nama) {
    const { did, baru } = await pastiAgen(p, k, org, nama);
    agen[nama] = did;
    catat("agen", baru ? "dicipta" : "dipakai", { nama: `${nama} ${pendekDid(did)}` });
    if (!baru) continue;
    await p.danaAgen(did, k.dana.isi);
    catat("dana", "diisi", { agen: nama, jumlah: k.dana.isi });
  }

  const adaPurge = Object.keys(bacaCincangan(k.rahsia.cincangan_fail)).some((n) => n.startsWith(k.rahsia.awalan_purge));
  const baris = binaGeran(kx, kontrak, agen, adaPurge);
  await p.geran(baris);
  r.geran_masa = new Date(kx.sekarang()).toISOString();
  simpan();
  catat("geran", adaPurge ? "geran_ok" : "geran_tanpa_purge", { baris: baris.length });
  catat("baki", "baki_nilai", { jumlah: await p.bakiPenyewa() });

  cetak(kx, ["langkah", "hasil"], langkah, {
    penyewa: pendekDid(penyewa), org: pendekDid(org), kontrak: r.kontrak,
    agen: Object.fromEntries(Object.entries(agen).map(([n, d]) => [n, pendekDid(d)])),
    geran: baris.map((g) => ({ agen: pendekDid(g.grantee), fungsi: g.function, hos: g.allowed_hosts })),
    langkah,
  });
}
