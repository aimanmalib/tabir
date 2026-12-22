// `tabir semak`: the public domain check (ADR-0023). It has its own contract
// and its own agent, whose one grant reaches a DNS service and nothing else.
// Checks made from the CLI are ours, so they are always logged as `ujian`.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { TabirRalat, type SemakRespons, type StatusSemak } from "./klien.ts";
import { cetak, pendekDid, type Konteks } from "./konteks.ts";
import { bacaRekod, namaKanonik, tulisRekod } from "./rekod.ts";
import { pastiAgen, pastiKontrak, type PenyediaT3 } from "./sedia.ts";

export const WASM_SEMAK = fileURLToPath(new URL("../../target/wasm32-wasip2/release/tabir_semak.wasm", import.meta.url));

/**
 * Set up the check, safe to run again: a registered version, an existing agent
 * and a transfer already made are all kept. Only the grant is written every
 * run, which renews it. The maps of the main contract are never touched.
 */
export async function perintahSemakSedia(kx: Konteks, p: PenyediaT3): Promise<void> {
  const { k } = kx;
  const s = k.semak;
  const r = bacaRekod(k.t3.rekod_fail);
  const org = r.org_did;
  if (!org) throw new TabirRalat("ralat.tiada_did_org", { fail: k.t3.rekod_fail });
  const semak = (r.semak ??= {});
  const simpan = () => tulisRekod(k.t3.rekod_fail, r);
  const langkah: { langkah: string; hasil: string }[] = [];
  const catat = (l: string, hasil: string, nilai: Record<string, string | number> = {}) =>
    langkah.push({ langkah: kx.t(`sedia.${l}`), hasil: kx.t(hasil, nilai) });

  const penyewa = await p.penyewaDid();
  const daftar = await pastiKontrak(p, s.kontrak, semak.kontrak, s.wasm || WASM_SEMAK);
  semak.kontrak = daftar.rekod;
  simpan();
  catat("kontrak", daftar.baru ? "sedia.didaftar" : "sedia.sudah", { versi: s.kontrak.versi, id: daftar.rekod.id ?? "" });

  const { did, baru } = await pastiAgen(p, k, org, s.agen);
  catat("agen", baru ? "sedia.dicipta" : "sedia.dipakai", { nama: `${s.agen} ${pendekDid(did)}` });
  mkdirSync(dirname(s.did_fail), { recursive: true, mode: 0o700 });
  writeFileSync(s.did_fail, `${did}\n`);
  catat("did", "semak.did_ditulis", { fail: s.did_fail });

  await p.geran([{
    grantee: did, contract_id: namaKanonik(penyewa, s.kontrak.nama), function: s.fungsi, scopes: [], allowed_hosts: [...s.hos],
  }]);
  semak.geran_masa = new Date(kx.sekarang()).toISOString();
  simpan();
  catat("geran", "semak.geran_ok", { agen: s.agen, fungsi: s.fungsi, hos: s.hos.join(", ") });

  if (semak.dana !== undefined) {
    catat("dana", "semak.sudah_didanai", { jumlah: semak.dana });
  } else if (s.dana > 0) {
    await p.danaAgen(did, s.dana);
    semak.dana = s.dana;
    simpan();
    catat("dana", "sedia.diisi", { agen: s.agen, jumlah: s.dana });
  } else {
    catat("dana", "semak.tiada_dana");
  }
  cetak(kx, ["langkah", "hasil"], langkah, { kontrak: semak.kontrak, agen: pendekDid(did), hos: s.hos, dana: semak.dana ?? 0, langkah });
}

/** One row per part, in the order a reader needs them. */
export function barisSemak(r: SemakRespons, t: Konteks["t"]): { bahagian: string; hasil: string }[] {
  const status = (s: StatusSemak | undefined) => t(`semak.status.${s ?? "tidak_diketahui"}`);
  const sambung = (...x: (string | false | undefined)[]) => x.filter(Boolean).join(", ");
  const induk = (naik: number | undefined) => !!naik && t("semak.dari_induk");
  const caa = r.caa?.status !== "ada" ? status(r.caa?.status)
    : !r.caa.terhad ? t("semak.tanpa_had")
      : r.caa.pengeluar?.join(", ") || t("semak.tiada_pengeluar");
  const alamat = [...(r.alamat?.ipv4 ?? []), ...(r.alamat?.ipv6 ?? [])].join(", ");
  const hasil: Record<string, string> = {
    alamat: alamat || status(r.gagal.includes("ipv6") ? "tidak_diketahui" : "tiada"),
    mel: r.mel?.pelayan?.join(", ") || status(r.mel?.status),
    spf: r.spf?.dasar ?? status(r.spf?.status),
    dmarc: sambung(r.dmarc?.dasar ?? status(r.dmarc?.status), induk(r.dmarc?.naik)),
    caa: sambung(caa, induk(r.caa?.naik)),
    dnssec: status(r.dnssec),
  };
  return Object.entries(hasil).map(([b, h]) => ({ bahagian: t(`semak.bahagian.${b}`), hasil: h }));
}

export async function perintahSemak(kx: Konteks, domain: string): Promise<void> {
  const r = await kx.klien.semakDomain({ domain, sumber: "ujian" });
  if (!r.wujud && !kx.json) {
    kx.tulis(kx.t("semak.tidak_wujud"));
    return;
  }
  cetak(kx, ["bahagian", "hasil"], r.wujud ? barisSemak(r, kx.t) : [], r);
}
