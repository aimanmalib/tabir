// Test harness: a temp state folder, a clock the test moves, a fake Terminal 3
// client that records what it was asked, and the real service on a free port.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SemakInput, SemakRespons } from "../../cli/src/klien.ts";
import { muat, type Konfig, type KonfigSemak } from "../../cli/src/konfig.ts";
import { bina } from "../src/jalan.ts";
import { KEPALA_UJIAN, LALUAN_API } from "../src/pelayan.ts";

/** Ten past the hour: outside the minutes kept for the watcher. */
export const MULA = Date.UTC(2026, 11, 22, 12, 10, 0);
export const JAM = 3_600_000;
export const JAWAPAN: SemakRespons = {
  wujud: true, dnssec: "ada", pertanyaan: 9, gagal: [], custom: { ejen_peranan: "awam", fungsi: "semak-domain", sumber: "awam" },
};

export class Servis {
  readonly akar = mkdtempSync(join(tmpdir(), "tabir-semak-"));
  readonly k: Konfig;
  kini = MULA;
  dipanggil: SemakInput[] = [];
  log: string[] = [];
  /** Requests that reached the service. */
  diterima = 0;
  /** Requests whose sender left before the answer, as the service saw it. */
  ditinggal = 0;
  /** What Terminal 3 does with a call. */
  jawab: (i: SemakInput) => Promise<SemakRespons> = async () => JAWAPAN;
  private s: Server | undefined;

  constructor(had: Partial<KonfigSemak["had"]> = {}) {
    this.k = muat({ HOME: this.akar, TABIR_KONFIG_DIR: join(this.akar, "konfig"), TABIR_STATE_DIR: join(this.akar, "state") });
    Object.assign(this.k.semak.had, { jeda_ms: 0, ...had });
    mkdirSync(join(this.akar, "state", "semak"), { recursive: true });
  }

  klien = {
    semakDomain: (i: SemakInput) => {
      this.dipanggil.push(i);
      return this.jawab(i);
    },
  };

  async buka(): Promise<this> {
    this.s = bina(this.k, this.klien, (b) => this.log.push(b), () => this.kini);
    this.s.on("request", (_req, res) => {
      this.diterima++;
      res.once("close", () => { if (!res.writableFinished) this.ditinggal++; });
    });
    await new Promise<void>((r) => this.s!.listen(0, "127.0.0.1", r));
    return this;
  }

  async tutup(): Promise<void> {
    this.s?.closeAllConnections();
    await new Promise<void>((r) => (this.s ? this.s.close(() => r()) : r()));
  }

  async buang(): Promise<void> {
    await this.tutup();
    rmSync(this.akar, { recursive: true, force: true });
  }

  url(laluan = LALUAN_API): string {
    return `http://127.0.0.1:${(this.s!.address() as AddressInfo).port}${laluan}`;
  }

  /** Ask as a visitor at `ip`, the way our proxy forwards a direct visitor. */
  async tanya(domain: unknown, o: { ip?: string; token?: string; bahasa?: string; isyarat?: AbortSignal } = {}) {
    const r = await fetch(this.url(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json", "X-Forwarded-For": o.ip ?? "192.0.2.10",
        ...(o.token === undefined ? {} : { [KEPALA_UJIAN]: o.token }),
      },
      body: JSON.stringify({ domain, ...(o.bahasa ? { bahasa: o.bahasa } : {}) }),
      ...(o.isyarat ? { signal: o.isyarat } : {}),
    });
    return { status: r.status, cuba: r.headers.get("retry-after"), isi: (await r.json()) as Record<string, unknown> };
  }
}
