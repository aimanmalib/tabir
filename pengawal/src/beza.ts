// Normalise Cloudflare DNS records and diff them against the stored baseline.

export interface Rekod {
  id: string;
  nama: string;
  jenis: string;
  kandungan: string;
  proxied: boolean;
  ttl: number;
}

export type JenisPerubahan = "ditambah" | "dibuang" | "diubah" | "proxied_bertukar";

export interface Beza {
  jenis: JenisPerubahan;
  /** Fields that differ (empty for added/removed). */
  medan: (keyof Rekod)[];
  sebelum: Rekod | null;
  selepas: Rekod | null;
}

const MEDAN: (keyof Rekod)[] = ["nama", "jenis", "kandungan", "proxied", "ttl"];

export function normalkan(r: Record<string, unknown>): Rekod {
  return {
    id: String(r.id ?? ""),
    nama: String(r.name ?? "").toLowerCase(),
    jenis: String(r.type ?? "").toUpperCase(),
    kandungan: String(r.content ?? ""),
    proxied: r.proxied === true,
    ttl: Number(r.ttl ?? 0),
  };
}

/** Stable identity: the Cloudflare record id, or name|type|content when a source has none. */
export function kunci(r: Rekod): string {
  return r.id || `${r.nama}|${r.jenis}|${r.kandungan}`;
}

export function susun(rekod: Rekod[]): Rekod[] {
  return [...rekod].sort((a, b) => (a.nama + a.jenis + a.kandungan + a.id).localeCompare(b.nama + b.jenis + b.kandungan + b.id));
}

export function banding(asas: Rekod[], kini: Rekod[]): Beza[] {
  const lama = new Map(asas.map((r) => [kunci(r), r]));
  const baru = new Map(kini.map((r) => [kunci(r), r]));
  const keluar: Beza[] = [];
  for (const r of susun(kini)) {
    const s = lama.get(kunci(r));
    if (!s) {
      keluar.push({ jenis: "ditambah", medan: [], sebelum: null, selepas: r });
      continue;
    }
    const medan = MEDAN.filter((m) => s[m] !== r[m]);
    if (medan.length === 0) continue;
    keluar.push({ jenis: medan.includes("proxied") ? "proxied_bertukar" : "diubah", medan, sebelum: s, selepas: r });
  }
  for (const s of susun(asas)) {
    if (!baru.has(kunci(s))) keluar.push({ jenis: "dibuang", medan: [], sebelum: s, selepas: null });
  }
  return keluar;
}
