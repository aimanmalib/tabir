// `tabir dana`: top up agents whose balance fell below dana.ambang, and `tabir init`.
import { chmodSync, copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { laluanKonfig } from "./konfig.ts";
import { cetak, pendekDid, pilihAgen, type Konteks } from "./konteks.ts";

export async function perintahDana(kx: Konteks, cuba: boolean): Promise<void> {
  const { ambang, isi } = kx.k.dana;
  if (kx.agenBendera) {
    // One named agent: top it up without reading its balance (Terminal 3 has no call for that).
    const agen = pilihAgen(kx);
    if (!cuba) await kx.klien.isiDana(agen, isi);
    const baris = [{ agen, ejen: "", baki: "", tindakan: kx.t(cuba ? "dana.akan_isi" : "dana.diisi", { jumlah: isi }) }];
    cetak(kx, ["agen", "tindakan"], baris, { ambang, isi, cuba, agen: baris });
    return;
  }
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
