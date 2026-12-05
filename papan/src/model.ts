// Dashboard data: what the generator reads (Sumber) and the counts it draws (DataPapan).
// Sources hold zone names in the watcher's records; DataPapan keeps counts only.
import type { Guna } from "../../cli/src/log.ts";
import { pendekDid } from "../../cli/src/konteks.ts";

export const KEPUTUSAN = ["dijangka", "perlu_semak", "mencurigakan", "belum"] as const;
export type Keputusan = (typeof KEPUTUSAN)[number];
export type StatusLarian = "asas" | "ok" | "gagal" | "dilangkau";

/** Raw inputs. `null` means the source was not available; the page then says so instead of showing zero. */
export interface Sumber {
  /** True for the bundled sample; the page shows a sample-data notice. */
  contoh?: boolean;
  dijana: string;
  ejen: { peranan: string; did: string }[];
  /** Calls per (day, agent, function), as `tabir guna` reports them. */
  guna: Guna[] | null;
  /**
   * Terminal 3's own count of agent calls over the window's complete UTC days
   * (`t3`), next to the activity-log rows for the same days (`log`).
   * `terpotong`: the log read stopped at its row cap. Absent in older files.
   */
  semakan?: { dari: string; hingga: string; t3: number; log: number; terpotong: boolean } | null;
  /** Lines of larian.jsonl (one per watcher run). */
  larian: { tamat: string; status: StatusLarian; zon: number }[] | null;
  /** Lines of sejarah.jsonl: changes, and triage outcomes (`baris: "keputusan"`). */
  sejarah: Record<string, unknown>[] | null;
  periksa: { masa: string; padanan: number } | null;
  akaun: number | null;
  kekerapan: { dns_minit: number; tetapan_jam: number };
}

export interface DataPapan {
  contoh: boolean;
  dijana: string;
  /** Day keys (YYYY-MM-DD, UTC), oldest first. */
  hari: string[];
  ejen: { peranan: string; did: string; jumlah: number }[];
  /** Calls per role per day, aligned with `hari`; null when the activity log was unavailable. */
  guna: { peranan: string; sehari: number[] }[] | null;
  dinafikanSehari: number[] | null;
  dinafikan: number | null;
  /** Activity log versus Terminal 3's own count; null when the count was not read. */
  semakan: { dari: string; hingga: string; t3: number; log: number; sepadan: boolean } | null;
  zon: number | null;
  akaun: number | null;
  larianTerakhir: { masa: string; status: StatusLarian } | null;
  perubahan: (Record<Keputusan, number> & { jumlah: number }) | null;
  periksa: { masa: string; padanan: number } | null;
  kekerapan: { dns_minit: number; tetapan_jam: number };
}

const HARI_MS = 86_400_000;

export function senaraiHari(dijana: string, n: number): string[] {
  const akhir = Date.parse(dijana.slice(0, 10) + "T00:00:00Z");
  return Array.from({ length: n }, (_, i) => new Date(akhir - (n - 1 - i) * HARI_MS).toISOString().slice(0, 10));
}

function kiraPerubahan(sejarah: Record<string, unknown>[], dari: string): DataPapan["perubahan"] {
  const kunci = (b: Record<string, unknown>) => `${b.larian}\u0000${b.zon_id}\u0000${b.rekod_id ?? ""}`;
  const keputusan = new Map<string, string>();
  for (const b of sejarah) {
    if (b.baris === "keputusan" && b.status === "ok" && typeof b.keputusan === "string") keputusan.set(kunci(b), b.keputusan);
  }
  const k = { jumlah: 0, dijangka: 0, perlu_semak: 0, mencurigakan: 0, belum: 0 };
  for (const b of sejarah) {
    if (b.baris === "keputusan" || typeof b.masa !== "string" || b.masa.slice(0, 10) < dari) continue;
    const rekod = (b.selepas ?? b.sebelum) as { id?: string } | null | undefined;
    const kep = keputusan.get(kunci({ ...b, rekod_id: rekod?.id ?? "" }));
    k.jumlah++;
    k[(KEPUTUSAN as readonly string[]).includes(kep ?? "") ? (kep as Keputusan) : "belum"]++;
  }
  return k;
}

export function kumpul(s: Sumber, nHari: number): DataPapan {
  const hari = senaraiHari(s.dijana, nHari);
  const indeks = new Map(hari.map((h, i) => [h, i]));
  const perananEjen = s.ejen.map((e) => e.peranan);

  let guna: DataPapan["guna"] = null;
  let dinafikanSehari: number[] | null = null;
  const jumlahEjen = new Map<string, number>();
  if (s.guna) {
    const peta = new Map(perananEjen.map((p) => [p, hari.map(() => 0)]));
    dinafikanSehari = hari.map(() => 0);
    for (const g of s.guna) {
      const i = indeks.get(g.hari);
      if (i === undefined) continue;
      let baris = peta.get(g.peranan);
      if (!baris) peta.set(g.peranan, (baris = hari.map(() => 0)));
      baris[i] = (baris[i] ?? 0) + g.jumlah;
      dinafikanSehari[i] = (dinafikanSehari[i] ?? 0) + g.dinafikan;
      jumlahEjen.set(g.peranan, (jumlahEjen.get(g.peranan) ?? 0) + g.jumlah);
    }
    guna = [...peta].map(([peranan, sehari]) => ({ peranan, sehari }));
  }

  const larian = s.larian?.filter((l) => l.status !== "dilangkau") ?? [];
  const akhir = larian.reduce<(typeof larian)[number] | undefined>((a, l) => (!a || l.tamat > a.tamat ? l : a), undefined);
  const lengkap = larian.filter((l) => l.status === "ok" || l.status === "asas");
  const zonAkhir = lengkap.reduce<(typeof larian)[number] | undefined>((a, l) => (!a || l.tamat > a.tamat ? l : a), undefined);

  return {
    contoh: s.contoh === true,
    dijana: s.dijana,
    hari,
    ejen: s.ejen.map((e) => ({ peranan: e.peranan, did: pendekDid(e.did), jumlah: jumlahEjen.get(e.peranan) ?? 0 })),
    guna,
    dinafikanSehari,
    dinafikan: dinafikanSehari ? dinafikanSehari.reduce((a, b) => a + b, 0) : null,
    semakan: s.semakan
      ? {
        dari: s.semakan.dari, hingga: s.semakan.hingga, t3: s.semakan.t3, log: s.semakan.log,
        sepadan: !s.semakan.terpotong && s.semakan.t3 === s.semakan.log,
      }
      : null,
    zon: zonAkhir ? zonAkhir.zon : null,
    akaun: s.akaun,
    larianTerakhir: akhir ? { masa: akhir.tamat, status: akhir.status } : null,
    perubahan: s.sejarah ? kiraPerubahan(s.sejarah, hari[0] ?? "") : null,
    periksa: s.periksa,
    kekerapan: s.kekerapan,
  };
}

/** Zone names that appear in the sources; the generator makes sure none of them reaches the page. */
export function namaZon(s: Sumber): string[] {
  const nama = new Set<string>();
  for (const b of s.sejarah ?? []) if (typeof b.zon === "string" && b.zon) nama.add(b.zon);
  return [...nama];
}
