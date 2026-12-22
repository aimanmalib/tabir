// "Watch this domain" on the public side (ADR-0026, ADR-0027). This service only leaves a request, reads a result and
// takes both away again: the agents and their keys are on the host, which checks every file here once more before use.
// The page key is made here, handed to the visitor once and not kept; files are named by its hash.
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import type { KonfigPantau } from "../../cli/src/konfig.ts";
import { idKunci, StorPantau, type HasilPantau, type SumberPantau } from "../../cli/src/pantau-stor.ts";
import type { Kira } from "./kira.ts";
import { namaDomain } from "./nama.ts";
import { Ditolak } from "./penyemak.ts";

/** What the watch page shows. `hasil` is null until the first read; `dijeda` = nothing is read while the switch is off. */
export interface JawapanPantau {
  domain: string;
  diminta: string;
  dijeda: boolean;
  hasil: Omit<HasilPantau, "asas"> | null;
}

export interface PilihanLaci {
  k: Pick<KonfigPantau, "aktif" | "folder" | "kunci_folder" | "state" | "henti_fail" | "siling_domain" | "had_ip_sehari">;
  kira: Kira;
  sekarang: () => number;
}

const KUNCI = /^[0-9a-f]{32}$/;
const HARI = 86_400_000;

export class LaciPantau {
  private readonly o: PilihanLaci;
  private readonly stor: StorPantau;

  constructor(o: PilihanLaci) {
    this.o = o;
    this.stor = new StorPantau(o.k);
  }

  private mati = () => !this.o.k.aktif || existsSync(this.o.k.henti_fail);

  /** Leave a request and return its page key. The limits count requests, so a stopped one still uses the day's share. */
  minta(p: { domain: unknown; pelawat: string; sumber: SumberPantau }): { kunci: string } {
    const { k, kira } = this.o;
    const kini = this.o.sekarang();
    if (this.mati()) throw new Ditolak("pantau_tutup");
    const domain = namaDomain(p.domain);
    if (domain === null) throw new Ditolak("nama");
    if (kira.pantauHariIni(p.pelawat) >= k.had_ip_sehari) throw new Ditolak("pantau_had", HARI - (kini % HARI));
    if (this.stor.semuaPermintaan().length >= k.siling_domain) throw new Ditolak("pantau_penuh");
    const kunci = randomBytes(16).toString("hex");
    kira.tambahPantau(p.pelawat);
    this.stor.tulisPermintaan({ id: idKunci(kunci), domain, masa: new Date(kini).toISOString(), sumber: p.sumber });
    return { kunci };
  }

  /** The id behind a key. A key of the wrong shape, one never given out and one whose watch ended are the same refusal. */
  private cari(kunci: unknown) {
    const p = typeof kunci === "string" && KUNCI.test(kunci) ? this.stor.permintaan(idKunci(kunci)) : null;
    if (!p) throw new Ditolak("pantau_tiada");
    return p;
  }

  baca(kunci: unknown): JawapanPantau {
    const p = this.cari(kunci);
    const h = this.stor.hasil(p.id);
    const hasil: Partial<HasilPantau> | null = h && { ...h };
    delete hasil?.asas;
    return { domain: p.domain, diminta: p.masa, dijeda: this.mati(), hasil: hasil as JawapanPantau["hasil"] };
  }

  /** Delete the domain and its result now, and ask the host to delete the agent's key. Works while the watch is off. */
  henti(kunci: unknown): { henti: true } {
    this.stor.hentikan(this.cari(kunci).id);
    return { henti: true };
  }
}
