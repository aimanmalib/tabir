// Mock Terminal 3 client (TABIR_OLOK=1). Answers from redacted fixtures under
// ujian/fikstur/olok/: fake zone names (*.example.test), documentation IPs.
// It never opens a network connection and never stores a secret.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  KontrakRalat, TabirRalat,
  type Aktiviti, type BacaInput, type Baki, type CfRespons, type HasilLog, type PilihanLog, type PurgeInput,
  type SemakInput, type SemakRespons, type T3Klien,
} from "./klien.ts";

export function folderFikstur(env: NodeJS.ProcessEnv = process.env): string {
  return env.TABIR_FIKSTUR || fileURLToPath(new URL("../../ujian/fikstur/olok", import.meta.url));
}

interface AktivitiFikstur extends Omit<Aktiviti, "timestamp_ms"> {
  umur_minit: number;
}

export class OlokKlien implements T3Klien {
  private readonly dir: string;
  private readonly sekarang: () => number;

  constructor(dir = folderFikstur(), sekarang: () => number = Date.now) {
    this.dir = dir;
    this.sekarang = sekarang;
  }

  private baca<T>(...bahagian: string[]): T | undefined {
    const fail = join(this.dir, ...bahagian);
    return existsSync(fail) ? (JSON.parse(readFileSync(fail, "utf8")) as T) : undefined;
  }

  private semakGeran(agen: string, fungsi: string): void {
    const geran = this.baca<Record<string, string[]>>("geran.json") ?? {};
    if (!(geran[agen] ?? []).includes(fungsi)) {
      throw new TabirRalat("ralat.dinafikan", { agen, fungsi });
    }
  }

  async cfBaca(agen: string, input: BacaInput): Promise<CfRespons> {
    this.semakGeran(agen, "cf-baca");
    if (!existsSync(join(this.dir, "cf", input.akaun))) throw new KontrakRalat("account_not_sealed");
    const r = this.baca<CfRespons>("cf", input.akaun, `${input.laluan}.json`);
    if (!r) throw new KontrakRalat("upstream_not_json: HTTP 404");
    return {
      ...r,
      custom: { ejen_peranan: input.peranan ?? "unspecified", fungsi: "cf-baca", akaun: input.akaun },
    };
  }

  async cfPurge(agen: string, input: PurgeInput): Promise<CfRespons> {
    this.semakGeran(agen, "cf-purge-url");
    const dasar = this.baca<Record<string, string>>("dasar-purge.json") ?? {};
    if (!(input.zon_id in dasar)) throw new KontrakRalat("zone_not_allowed");
    if (input.url.length === 0 || input.url.length > 30) throw new KontrakRalat("url_count");
    if (!existsSync(join(this.dir, "cf", input.akaun, "purge.json"))) throw new KontrakRalat("account_not_sealed");
    return {
      result: { id: input.zon_id },
      success: true,
      errors: [],
      custom: { ejen_peranan: input.peranan ?? "unspecified", fungsi: "cf-purge-url", bilangan_url: String(input.url.length) },
    };
  }

  async semakDomain(input: SemakInput): Promise<SemakRespons> {
    const r = this.baca<Record<string, SemakRespons>>("semak.json")?.[input.domain] ?? { wujud: false, pertanyaan: 1, gagal: [] };
    return { ...r, custom: { ejen_peranan: "awam", fungsi: "semak-domain", sumber: input.sumber } };
  }

  private aktiviti(dariMs: number, hinggaMs: number, ejenSahaja: boolean): Aktiviti[] {
    const kini = this.sekarang();
    const senarai = this.baca<AktivitiFikstur[]>("aktiviti.json") ?? [];
    return senarai
      .map(({ umur_minit, ...e }) => ({ ...e, timestamp_ms: kini - umur_minit * 60_000 }))
      .filter((e) => e.timestamp_ms >= dariMs && e.timestamp_ms <= hinggaMs)
      .filter((e) => !ejenSahaja || e.caller_type !== "human");
  }

  async log(dariMs: number, had: number, pilihan: PilihanLog = {}): Promise<HasilLog> {
    const semua = this.aktiviti(dariMs, pilihan.hinggaMs ?? Infinity, pilihan.ejenSahaja === true);
    return { entri: semua.slice(0, had), terpotong: semua.length > had };
  }

  async kiraAktiviti(dariMs: number, hinggaMs: number): Promise<number> {
    return this.aktiviti(dariMs, hinggaMs - 1, true).length;
  }

  async meteraiRahsia(nama: string, nilai: string): Promise<void> {
    // Nothing to store: the mock has no secrets map, and the value is dropped here.
    void nama;
    void nilai;
  }

  async bakiPenyewa(): Promise<number> {
    const b = this.baca<{ tersedia: number }>("baki-penyewa.json");
    if (!b) throw new KontrakRalat("balance_unavailable");
    return b.tersedia;
  }

  async baki(agen: string[]): Promise<Baki[]> {
    const b = this.baca<Record<string, { did: string; tersedia: number }>>("baki.json") ?? {};
    return agen.map((a) => ({ agen: a, did: b[a]?.did ?? "", tersedia: b[a]?.tersedia ?? 0 }));
  }

  async isiDana(agen: string, jumlah: number): Promise<void> {
    // The mock does not move credits.
    void agen;
    void jumlah;
  }

  async tambahOperator(did: string, kredit: number, nota: string): Promise<{ seq_no: number }> {
    // The mock adds no member and moves no credits; sequence 0 marks the record as offline.
    void did;
    void kredit;
    void nota;
    return { seq_no: 0 };
  }
}
