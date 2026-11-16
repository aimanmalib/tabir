// `tabir dana`: top up agents whose balance fell below dana.ambang, and `tabir init`.
import { chmodSync, copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { laluanKonfig } from "./konfig.ts";
import { cetak, pendekDid, type Konteks } from "./konteks.ts";

export async function perintahDana(kx: Konteks, cuba: boolean): Promise<void> {
  const { ambang, isi } = kx.k.dana;
  const baki = await kx.klien.baki(kx.k.agen.nama);
  const baris = [];
  for (const b of baki) {
    const perlu = b.tersedia < ambang;
    if (perlu && !cuba) await kx.klien.isiDana(b.agen, isi);
    baris.push({
      agen: b.agen, ejen: pendekDid(b.did), baki: b.tersedia,
      tindakan: perlu ? kx.t(cuba ? "dana.akan_isi" : "dana.diisi", { jumlah: isi }) : kx.t("dana.cukup"),
    });
  }
  cetak(kx, ["agen", "ejen", "baki", "tindakan"], baris, { ambang, isi, cuba, agen: baris });
}

export const CONTOH_KONFIG = fileURLToPath(new URL("../../contoh/tabir.json", import.meta.url));

/** Create the config and state folders (0700) and an example config. No network. */
export function perintahInit(kx: Konteks): void {
  const fail = laluanKonfig(kx.env);
  for (const d of [dirname(fail), kx.k.agen.folder, kx.k.state]) {
    mkdirSync(d, { recursive: true, mode: 0o700 });
    chmodSync(d, 0o700);
  }
  if (existsSync(fail)) {
    kx.tulis(kx.t("init.konfig_ada", { fail }));
  } else {
    copyFileSync(CONTOH_KONFIG, fail);
    chmodSync(fail, 0o600);
    kx.tulis(kx.t("init.konfig_dicipta", { fail }));
  }
  kx.tulis(kx.t("init.langkah", { kunci: kx.k.penyewa.kunci_fail }));
}
