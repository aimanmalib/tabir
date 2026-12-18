// `tabir cf zon|dns|tetapan|purge`: Cloudflare through the tabir-cf contract.
import { KontrakRalat, TabirRalat, type CfRespons } from "./klien.ts";
import { cetak, pilihAgen, type Konteks } from "./konteks.ts";
import { bacaCincangan, pecahAkaun } from "./rahsia.ts";

interface Zon {
  akaun: string;
  id: string;
  name: string;
  status: string;
}

const ID_ZON = /^[0-9a-f]{32}$/;

/** Fetch every page of a list path (bounded by cf.had_halaman). */
export async function semuaHalaman(kx: Konteks, agen: string, akaun: string, laluan: string): Promise<unknown[]> {
  const keluar: unknown[] = [];
  for (let page = 1; page <= kx.k.cf.had_halaman; page++) {
    const r: CfRespons = await kx.klien.cfBaca(agen, {
      akaun, laluan, peranan: agen,
      query: { page: String(page), per_page: String(kx.k.cf.per_halaman) },
    });
    if (!r.success) throw new TabirRalat("ralat.cf_gagal", { ralat: JSON.stringify(r.errors) });
    if (Array.isArray(r.result)) keluar.push(...r.result);
    const jumlah = r.result_info?.total_pages ?? 1;
    if (page >= jumlah) break;
  }
  return keluar;
}

/**
 * Accounts to read: --akaun, else the accounts the watcher reads (sealed ones,
 * same rule as the watcher, so one unsealed label does not fail the whole
 * command). Before anything is sealed, the configured list as is.
 */
function senaraiAkaun(kx: Konteks, akaun: string | undefined): string[] {
  if (akaun) return [akaun];
  const adaMeterai = Object.keys(bacaCincangan(kx.k.rahsia.cincangan_fail)).length > 0;
  const senarai = adaMeterai ? pecahAkaun(kx.k).aktif : kx.k.akaun;
  if (senarai.length === 0) throw new TabirRalat("ralat.tiada_akaun", {}, 2);
  return senarai;
}

export async function zon(kx: Konteks, akaun: string | undefined, agen = pilihAgen(kx)): Promise<Zon[]> {
  const keluar: Zon[] = [];
  for (const a of senaraiAkaun(kx, akaun)) {
    for (const z of (await semuaHalaman(kx, agen, a, "zones")) as Record<string, unknown>[]) {
      keluar.push({ akaun: a, id: String(z.id ?? ""), name: String(z.name ?? ""), status: String(z.status ?? "") });
    }
  }
  return keluar;
}

/** Resolve a zone given by name or 32-hex id to its account and id. */
export async function cariZon(kx: Konteks, rujukan: string, akaun: string | undefined, agen: string): Promise<Zon> {
  const semua = await zon(kx, akaun, agen);
  const z = semua.find((x) => (ID_ZON.test(rujukan) ? x.id === rujukan : x.name === rujukan.toLowerCase()));
  if (!z) throw new TabirRalat("ralat.zon_tiada", { zon: rujukan }, 1);
  return z;
}

export async function perintahZon(kx: Konteks, akaun: string | undefined): Promise<void> {
  const z = await zon(kx, akaun);
  cetak(kx, ["akaun", "nama", "status", "id"], z.map((x) => ({ akaun: x.akaun, nama: x.name, status: x.status, id: x.id })), z);
}

export async function perintahDns(kx: Konteks, rujukan: string, akaun: string | undefined): Promise<void> {
  const agen = pilihAgen(kx);
  const z = await cariZon(kx, rujukan, akaun, agen);
  const rekod = (await semuaHalaman(kx, agen, z.akaun, `zones/${z.id}/dns_records`)) as Record<string, unknown>[];
  const baris = rekod.map((r) => ({
    nama: String(r.name ?? ""), jenis: String(r.type ?? ""), kandungan: String(r.content ?? ""),
    proxied: r.proxied === true ? kx.t("umum.ya") : kx.t("umum.tidak"), ttl: Number(r.ttl ?? 0),
  }));
  cetak(kx, ["nama", "jenis", "kandungan", "proxied", "ttl"], baris, { zon: z, rekod });
}

export async function perintahTetapan(kx: Konteks, rujukan: string, akaun: string | undefined): Promise<void> {
  const agen = pilihAgen(kx);
  const z = await cariZon(kx, rujukan, akaun, agen);
  const r = await kx.klien.cfBaca(agen, { akaun: z.akaun, laluan: `zones/${z.id}/settings`, peranan: agen });
  if (!r.success) throw new TabirRalat("ralat.cf_gagal", { ralat: JSON.stringify(r.errors) });
  const tetapan = (Array.isArray(r.result) ? r.result : []) as Record<string, unknown>[];
  const baris = tetapan.map((s) => ({
    tetapan: String(s.id ?? ""),
    nilai: typeof s.value === "object" ? JSON.stringify(s.value) : String(s.value ?? ""),
  }));
  cetak(kx, ["tetapan", "nilai"], baris, { zon: z, tetapan });
}

export async function perintahPurge(kx: Konteks, rujukan: string, url: string[], akaun: string | undefined): Promise<void> {
  // No default agent for a write: the caller must name one (normally `deploy`).
  const agen = pilihAgen(kx, true);
  if (url.length === 0) throw new TabirRalat("ralat.purge_tiada_url", {}, 2);
  const z = await cariZon(kx, rujukan, akaun, agen);
  const r = await purgeAtauTerangkan(kx, agen, z.akaun, { akaun: z.akaun, zon_id: z.id, url, peranan: agen });
  if (!r.success) throw new TabirRalat("ralat.cf_gagal", { ralat: JSON.stringify(r.errors) });
  if (kx.json) cetak(kx, [], [], { zon: z, url, keputusan: r });
  else kx.tulis(kx.t("purge.berjaya", { bilangan: url.length, zon: z.name }));
}

// The call still goes to Terminal 3 (a grant refusal must stay visible in its
// log); only the "no token" answer is reworded, because the fix for purge is
// `meterai --purge`, not the read-token command the generic message names.
async function purgeAtauTerangkan(
  kx: Konteks, agen: string, akaun: string, input: Parameters<Konteks["klien"]["cfPurge"]>[1],
): ReturnType<Konteks["klien"]["cfPurge"]> {
  try {
    return await kx.klien.cfPurge(agen, input);
  } catch (e) {
    if (e instanceof KontrakRalat && e.kod === "account_not_sealed") throw new TabirRalat("ralat.purge_belum_dihidupkan", { akaun });
    throw e;
  }
}
