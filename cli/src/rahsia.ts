// `tabir rahsia meterai` and `tabir periksa-rahsia`.
// The token value lives only in memory between the hidden prompt and the SDK
// call. On disk we keep its SHA-256, so a later scan can prove it never leaked.
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { TabirRalat } from "./klien.ts";
import type { Konfig } from "./konfig.ts";
import { cetak, pilihAgen, type Konteks } from "./konteks.ts";

const LABEL = /^[a-z0-9_]{1,32}$/;

export type Cincangan = Record<string, { sha256: string; masa: string }>;

export function sha256(nilai: string): string {
  return createHash("sha256").update(nilai, "utf8").digest("hex");
}

export function bacaCincangan(fail: string): Cincangan {
  return existsSync(fail) ? (JSON.parse(readFileSync(fail, "utf8")) as Cincangan) : {};
}

export interface PecahanAkaun {
  /** Accounts with a sealed read token: config order, then sealed-only labels sorted. */
  aktif: string[];
  /** Accounts without one: skipped, no Terminal 3 call. */
  tanpa: string[];
}

/**
 * Split the configured accounts by whether `cf_<label>` was sealed (the hash file holds the names).
 * With `pengawal.akaun_dari_meterai`, a sealed read token whose label is not in `akaun` is watched too,
 * so sealing a new account needs no config edit. Purge tokens are never read as accounts.
 */
export function pecahAkaun(k: Pick<Konfig, "akaun" | "rahsia" | "pengawal">): PecahanAkaun {
  const c = bacaCincangan(k.rahsia.cincangan_fail);
  const { awalan_baca: baca, awalan_purge: purge } = k.rahsia;
  const aktif: string[] = [];
  const tanpa: string[] = [];
  for (const a of k.akaun) (`${baca}${a}` in c ? aktif : tanpa).push(a);
  if (k.pengawal.akaun_dari_meterai) {
    const tambahan = Object.keys(c)
      .filter((n) => n.startsWith(baca) && !n.startsWith(purge))
      .map((n) => n.slice(baca.length))
      .filter((a) => a.length > 0 && !k.akaun.includes(a))
      .sort();
    aktif.push(...tambahan);
  }
  return { aktif, tanpa };
}

function tulisCincangan(fail: string, c: Cincangan): void {
  mkdirSync(dirname(fail), { recursive: true, mode: 0o700 });
  const sementara = `${fail}.${process.pid}.tmp`;
  writeFileSync(sementara, JSON.stringify(c, null, 2) + "\n", { mode: 0o600 });
  renameSync(sementara, fail);
}

export async function perintahMeterai(kx: Konteks, label: string, purge: boolean): Promise<void> {
  if (!LABEL.test(label)) throw new TabirRalat("ralat.label_tidak_sah", { label }, 2);
  const nama = `${purge ? kx.k.rahsia.awalan_purge : kx.k.rahsia.awalan_baca}${label}`;
  const nilai = (await kx.bacaRahsia(kx.t("meterai.gesaan", { nama }))).trim();
  if (nilai.length < 20 || nilai.length > 200 || /\s/.test(nilai)) {
    throw new TabirRalat("ralat.rahsia_bentuk", {}, 2);
  }
  await kx.klien.meteraiRahsia(nama, nilai);
  const c = bacaCincangan(kx.k.rahsia.cincangan_fail);
  c[nama] = { sha256: sha256(nilai), masa: new Date(kx.sekarang()).toISOString() };
  tulisCincangan(kx.k.rahsia.cincangan_fail, c);
  kx.tulis(kx.t("meterai.disimpan", { nama }));

  if (purge) return;
  // One read through the contract proves the sealed token works.
  const agen = pilihAgen(kx);
  try {
    const r = await kx.klien.cfBaca(agen, { akaun: label, laluan: "zones", query: { per_page: "1" }, peranan: agen });
    kx.tulis(r.success ? kx.t("meterai.uji_lulus", { agen }) : kx.t("meterai.uji_gagal", { ralat: JSON.stringify(r.errors) }));
  } catch (e) {
    kx.tulis(kx.t("meterai.uji_gagal", { ralat: e instanceof Error ? e.message : String(e) }));
  }
}

export interface Padanan {
  fail: string;
  baris: number;
  nama: string;
}

export interface HasilPeriksa {
  fail_diimbas: number;
  calon: number;
  cincangan: number;
  padanan: Padanan[];
}

function* jalan(laluan: string, abai: Set<string>): Generator<string> {
  let st;
  try {
    st = lstatSync(laluan);
  } catch {
    return;
  }
  if (st.isSymbolicLink()) return;
  if (st.isFile()) {
    yield laluan;
    return;
  }
  if (!st.isDirectory()) return;
  for (const nama of readdirSync(laluan).sort()) {
    if (!abai.has(nama)) yield* jalan(join(laluan, nama), abai);
  }
}

/** Scan files for token-shaped strings and compare each one's SHA-256 with the sealed hashes. */
export function periksa(k: Pick<Konfig, "rahsia" | "periksa">, laluan = k.periksa.laluan): HasilPeriksa {
  const c = bacaCincangan(k.rahsia.cincangan_fail);
  const dikenali = new Map(Object.entries(c).map(([nama, v]) => [v.sha256, nama]));
  const corak = k.periksa.corak.map((p) => new RegExp(p, "g"));
  const abai = new Set(k.periksa.abai);
  const hasil: HasilPeriksa = { fail_diimbas: 0, calon: 0, cincangan: dikenali.size, padanan: [] };
  const dilihat = new Set<string>();
  for (const akar of laluan) {
    for (const fail of jalan(akar, abai)) {
      if (dilihat.has(fail)) continue;
      dilihat.add(fail);
      let buf: Buffer;
      try {
        if (lstatSync(fail).size > k.periksa.had_bait) continue;
        buf = readFileSync(fail);
      } catch {
        continue;
      }
      if (buf.includes(0)) continue;
      hasil.fail_diimbas++;
      buf.toString("utf8").split("\n").forEach((teks, i) => {
        for (const re of corak) {
          for (const m of teks.matchAll(re)) {
            hasil.calon++;
            const nama = dikenali.get(sha256(m[0]));
            if (nama) hasil.padanan.push({ fail, baris: i + 1, nama });
          }
        }
      });
    }
  }
  return hasil;
}

export function perintahPeriksa(kx: Konteks): number {
  const h = periksa(kx.k);
  if (kx.json) {
    kx.tulis(JSON.stringify(h, null, 2));
  } else {
    if (h.cincangan === 0) kx.tulis(kx.t("periksa.tiada_cincangan"));
    kx.tulis(kx.t("periksa.ringkasan", { fail: h.fail_diimbas, calon: h.calon, padanan: h.padanan.length }));
    if (h.padanan.length > 0) {
      cetak(kx, ["fail", "baris", "nama"], h.padanan.map((p) => ({ ...p })));
    }
  }
  return h.padanan.length > 0 ? 1 : 0;
}
