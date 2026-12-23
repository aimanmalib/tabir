// `tabir pantau`: watch domains for people who asked on the public page (ADR-0026).
// `tik` runs once a minute from cron and does ONE thing: set up one request
// (an agent, its credits, its one permission) or read one domain that is due.
// Stops and expiries come first and need no Terminal 3 call. No message, log
// line or agent name here carries a domain, and errors are named by code only.
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { namaDomain } from "../../semak/src/nama.ts";
import { KontrakRalat, KreditRalat, TabirRalat, type SemakInput, type SemakRespons } from "./klien.ts";
import type { Konfig } from "./konfig.ts";
import { cetak, type Konteks } from "./konteks.ts";
import {
  idKunci, StorPantau, tandaSegar, type DaftarPantau, type EntriPantau, type HasilPantau, type KunciPantau, type PermintaanPantau,
} from "./pantau-stor.ts";
import { TelegramTik, type Ambil } from "./pantau-telegram.ts";
import { bacaRekod, didPenyewa, namaKanonik } from "./rekod.ts";
import type { Geran } from "./sedia.ts";

/** The Terminal 3 calls a watch needs. */
export interface KlienPantau {
  ciptaAgen(org: string, nama: string): Promise<{ did: string; kunci: string; key_id: string }>;
  danaAgen(did: string, kredit: number, nota?: string): Promise<void>;
  /** Route A: the organisation lets this agent reach the DNS host in calls it makes for itself. */
  izinHos(org: string, did: string): Promise<void>;
  /** Route B: a grant from the tenant. */
  geran(baris: Geran[]): Promise<void>;
  bakiPenyewa(): Promise<number>;
  /** One check with a watch's own key; `wakil` = for the tenant (route B). */
  semakSebagai(kunci: string, wakil: boolean, input: SemakInput): Promise<SemakRespons>;
  /** One check by the public check's agent. */
  semakDomain(input: SemakInput): Promise<SemakRespons>;
}

export type KonfigTik = Pick<Konfig, "pantau" | "semak" | "dana" | "t3" | "penyewa">;

export interface PilihanTik {
  k: Konfig;
  /** Opened only when a call is about to be made. */
  klien: () => Promise<KlienPantau>;
  sekarang: () => number;
  /** Stands in for `fetch` towards Telegram in tests. */
  ambil?: Ambil;
}

/** What one run did. `kod` names a failure and never quotes one. */
export interface HasilTik {
  apa: "tiada" | "mati" | "pengawal" | "sedia" | "baca" | "isi" | "gagal";
  tamat: number;
  kod?: string;
  /** Telegram did not take a call of this run; reads are not affected. */
  telegram?: string;
}

const MINIT = 60_000;
const HARI = 1440 * MINIT;
const NOTA = "tabir pantau";
const iso = (ms: number) => new Date(ms).toISOString();

export { idKunci };

/** Each part of an answer as one comparable value; a part whose DNS question got no answer is left out. */
export function nilaiBahagian(r: SemakRespons): Record<string, string> {
  if (!r.wujud) return { wujud: "tiada" };
  const susun = (...x: (string[] | undefined)[]) => x.flatMap((v) => v ?? []).sort();
  const semua: Record<string, unknown[] | null> = {
    wujud: ["ada"],
    alamat: r.gagal.some((g) => g === "ipv4" || g === "ipv6") ? null : susun(r.alamat?.ipv4, r.alamat?.ipv6),
    mel: r.mel ? [r.mel.status, ...susun(r.mel.pelayan)] : null,
    spf: r.spf ? [r.spf.status, r.spf.dasar] : null,
    dmarc: r.dmarc ? [r.dmarc.status, r.dmarc.dasar, r.dmarc.naik] : null,
    caa: r.caa ? [r.caa.status, r.caa.terhad, ...susun(r.caa.pengeluar)] : null,
    dnssec: r.dnssec ? [r.dnssec] : null,
  };
  return Object.fromEntries(Object.entries(semua).flatMap(([b, v]) =>
    v === null || v[0] === "tidak_diketahui" ? [] : [[b, b === "wujud" ? "ada" : JSON.stringify(v)]]));
}

function kodRalat(e: unknown): string {
  return e instanceof KontrakRalat ? e.kod : e instanceof TabirRalat ? e.kunci : "tidak_dijangka";
}

class Tik {
  private readonly o: PilihanTik;
  private readonly stor: StorPantau;
  private readonly mula: number;
  private readonly d: DaftarPantau;
  private readonly mati: boolean;
  private readonly telegram: TelegramTik;

  constructor(o: PilihanTik) {
    this.o = o;
    this.mula = o.sekarang();
    this.stor = new StorPantau(o.k.pantau);
    this.stor.sedia();
    this.d = this.stor.daftar();
    this.mati = !o.k.pantau.aktif || existsSync(o.k.pantau.henti_fail);
    this.telegram = new TelegramTik(o.k.pantau, this.stor, this.mati, o.ambil);
  }

  private simpan = () => this.stor.tulisDaftar(this.d);

  /** This run's minute plus `minit`: a daily drift of seconds would otherwise move a read out of cron's minutes. */
  private nanti = (minit: number) => Math.floor(this.mula / MINIT) * MINIT + minit * MINIT;

  /** Stops, expiries and requests whose file is gone. Nothing here calls Terminal 3. */
  private tamatkan(): number {
    const henti = this.stor.henti();
    const ids = new Set([
      ...henti, ...this.d.aktif.filter((e) => Date.parse(e.tamat) <= this.mula || !this.stor.permintaan(e.id)).map((e) => e.id),
    ]);
    const habis = this.d.aktif.filter((e) => ids.has(e.id));
    for (const e of habis) if (e.sumber === "ujian") this.stor.pulangSimpanan(e.id);
    for (const id of ids) this.stor.lupakan(id);
    this.telegram.tamat(ids);
    if (habis.length > 0) {
      this.d.aktif = this.d.aktif.filter((e) => !ids.has(e.id));
      this.d.tamat.push(...habis.map(({ sumber, laluan, did, panggilan }) => ({ sumber, laluan, did, panggilan })));
      this.simpan();
    }
    for (const id of henti) this.stor.selesaiHenti(id);
    return ids.size;
  }

  /** The tenant's credit after a transfer must stay at or above the floor the watcher stops at. */
  private async pastiBaki(klien: KlienPantau): Promise<void> {
    const { henti_baki } = this.o.k.dana;
    const kredit = this.o.k.pantau.dana_kredit;
    if ((await klien.bakiPenyewa()) - kredit < henti_baki) throw new TabirRalat("pantau.baki_rendah", { henti_baki });
  }

  private daftarkan(p: PermintaanPantau): EntriPantau {
    const { laluan, tamat_hari } = this.o.k.pantau;
    const e: EntriPantau = {
      id: p.id, sumber: p.sumber, laluan, did: null, mula: iso(this.mula), tamat: iso(this.mula + tamat_hari * HARI),
      dana: 0, isi: 0, panggilan: 0, sedia: false, seterusnya: this.mula,
    };
    this.d.aktif.push(e);
    this.simpan();
    return e;
  }

  /** Each step is written down when done, so a run that dies does not make a second agent or a second transfer. */
  private async sediakan(e: EntriPantau): Promise<void> {
    const { k } = this.o;
    const p = k.pantau;
    if (e.sumber === "ujian") this.stor.gunaSimpanan(e.id);
    let a: KunciPantau | null = this.stor.kunci(e.id);
    const digeran = [...this.d.aktif, ...this.d.tamat].filter((x) => x.laluan === "B" && x.did && x !== e).length;
    if (e.laluan === "A" || a || digeran < p.geran_maks) {
      const org = bacaRekod(k.t3.rekod_fail).org_did;
      if (!org) throw new TabirRalat("ralat.tiada_did_org", { fail: k.t3.rekod_fail });
      const klien = await this.o.klien();
      if (!a?.dana) await this.pastiBaki(klien);
      if (!a) {
        const { did, kunci, key_id } = await klien.ciptaAgen(org, `${k.t3.agen_awalan}pantau-${randomBytes(4).toString("hex")}`);
        this.stor.tulisKunci(e.id, (a = { did, kunci, key_id }));
      }
      e.did = a.did;
      this.simpan();
      if (!a.dana) {
        await klien.danaAgen(a.did, p.dana_kredit, NOTA);
        this.stor.tulisKunci(e.id, (a = { ...a, dana: p.dana_kredit }));
      }
      e.dana = a.dana ?? 0;
      if (!a.izin) {
        if (e.laluan === "A") await klien.izinHos(org, a.did);
        else {
          await klien.geran([{
            grantee: a.did, contract_id: namaKanonik(didPenyewa(k), k.semak.kontrak.nama), function: k.semak.fungsi, scopes: [], allowed_hosts: [...k.semak.hos],
          }]);
        }
        this.stor.tulisKunci(e.id, { ...a, izin: true });
      }
    }
    e.sedia = true;
    e.seterusnya = this.mula;
  }

  private async tanya(e: EntriPantau, domain: string): Promise<SemakRespons> {
    const klien = await this.o.klien();
    const input: SemakInput = { domain, sumber: e.sumber };
    if (e.did) {
      const a = this.stor.kunci(e.id);
      if (!a) throw new TabirRalat("pantau.tiada_kunci");
      return klien.semakSebagai(a.kunci, e.laluan === "B", input);
    }
    const mula = this.o.sekarang();
    try {
      return await klien.semakDomain(input);
    } finally {
      // Kept for a failed call too: one that timed out here may still be in the log.
      this.stor.catatAwam({ mula, tamat: this.o.sekarang(), sumber: e.sumber });
    }
  }

  private tulisHasil(e: EntriPantau, status: HasilPantau["status"], r?: SemakRespons): void {
    // The visitor pressed Stop during the call: what they deleted is not written back.
    if (!this.stor.permintaan(e.id)) return;
    const lama = this.stor.hasil(e.id);
    const h: HasilPantau = {
      perubahan: [], asas: {}, ...lama, status, seterusnya: iso(e.seterusnya), tamat: e.tamat,
      telegram: this.telegram.keadaan(e.id),
    };
    if (r) {
      const semakan = { ...r };
      delete semakan.custom;
      const baharu = nilaiBahagian(r);
      const beza = Object.keys(baharu).filter((b) => h.asas[b] !== undefined && h.asas[b] !== baharu[b]);
      h.masa = iso(this.o.sekarang());
      h.semakan = semakan;
      if (beza.length > 0) {
        h.perubahan = [{ masa: h.masa, bahagian: beza }, ...h.perubahan].slice(0, this.o.k.pantau.had_perubahan);
        this.telegram.ubah(e.id, beza);
      }
      h.asas = { ...h.asas, ...baharu };
    }
    this.stor.tulisHasil(e.id, h);
  }

  /** Refill an agent that ran out; the read is tried again a minute later, when the transfer has landed. */
  private async isi(e: EntriPantau): Promise<HasilTik["apa"]> {
    const p = this.o.k.pantau;
    if (e.isi >= p.isi_semula_maks) {
      e.habis = true;
      this.tulisHasil(e, "habis");
      return "gagal";
    }
    const klien = await this.o.klien();
    await this.pastiBaki(klien);
    e.isi++;
    this.simpan();
    await klien.danaAgen(e.did!, p.dana_kredit, NOTA);
    e.dana += p.dana_kredit;
    e.seterusnya = this.nanti(1);
    return "isi";
  }

  private async baca(e: EntriPantau): Promise<HasilTik["apa"]> {
    const p = this.stor.permintaan(e.id);
    if (!p) return "tiada";
    let r: SemakRespons;
    try {
      r = await this.tanya(e, p.domain);
    } catch (x) {
      if (x instanceof KreditRalat && e.did) return this.isi(e);
      throw x;
    }
    e.panggilan++;
    e.seterusnya = this.nanti(this.o.k.pantau.selang_minit);
    this.tulisHasil(e, "ok", r);
    return "baca";
  }

  private async satu(e: EntriPantau): Promise<Omit<HasilTik, "tamat">> {
    try {
      if (e.sedia) return { apa: await this.baca(e) };
      await this.sediakan(e);
      return { apa: "sedia" };
    } catch (x) {
      e.seterusnya = this.nanti(this.o.k.pantau.cuba_minit);
      if (e.sedia) this.tulisHasil(e, "gagal");
      return { apa: "gagal", kod: kodRalat(x) };
    } finally {
      this.simpan();
    }
  }

  private pengawal(): boolean {
    const l = this.o.k.semak.laluan;
    const minit = new Date(this.mula).getUTCMinutes();
    return tandaSegar(l.fail, l.maks_ms, this.mula) || l.minit.some(([dari, ke]) => minit >= dari && minit <= ke);
  }

  async jalan(): Promise<HasilTik> {
    const p = this.o.k.pantau;
    const tamat = this.tamatkan();
    let h: Omit<HasilTik, "tamat"> = { apa: "tiada" };
    let menunggu = false;
    await this.telegram.terima(this.stor.semuaPermintaan().map((x) => x.id));
    if (this.mati) {
      h = { apa: "mati" };
    } else {
      const tiba = (sedia: boolean) => this.d.aktif
        .filter((e) => e.sedia === sedia && !e.habis && e.seterusnya <= this.mula).sort((a, b) => a.seterusnya - b.seterusnya);
      const ada = new Set(this.d.aktif.map((e) => e.id));
      const baharu = this.d.aktif.length < p.siling_domain ? this.stor.semuaPermintaan().filter((x) => !ada.has(x.id)) : [];
      const kerja = tiba(false)[0] ?? baharu[0] ?? tiba(true)[0];
      if (kerja && this.pengawal()) h = { apa: "pengawal" };
      else if (kerja) h = await this.satu("domain" in kerja ? this.daftarkan(kerja) : kerja);
      menunggu = h.apa === "pengawal" || baharu.some((x) => !this.d.aktif.some((e) => e.id === x.id));
    }
    // Never later than one interval, so a changed config or a removed off switch is noticed.
    const bila = this.d.aktif.filter((e) => !e.habis).map((e) => e.seterusnya);
    this.stor.tulisSeterusnya(menunggu ? 0 : Math.min(this.mula + p.selang_minit * MINIT, ...(h.apa === "mati" ? [] : bila)), this.mula);
    await this.telegram.hantar();
    this.telegram.tandakan(this.stor.semuaPermintaan().length > 0);
    return { ...h, tamat, ...(this.telegram.kod ? { telegram: this.telegram.kod } : {}) };
  }
}

export const tik = async (o: PilihanTik): Promise<HasilTik> => new Tik(o).jalan();

export async function perintahPantauTik(kx: Konteks, klien: () => Promise<KlienPantau>): Promise<number> {
  const h = await tik({ k: kx.k, klien, sekarang: kx.sekarang });
  if (kx.json) kx.tulis(JSON.stringify(h));
  else if (h.tamat > 0 || h.apa !== "tiada") {
    kx.tulis(`${iso(kx.sekarang())} ${kx.t(`pantau.tik.${h.apa}`, { kod: h.kod ?? "" })} ${kx.t("pantau.tamat", { n: h.tamat })}`);
  }
  if (h.telegram && !kx.json) kx.tulis(`${iso(kx.sekarang())} ${kx.t("pantau.telegram.gagal", { kod: h.telegram })}`);
  return h.apa === "gagal" || h.telegram ? 1 : 0;
}

/** One request of our own. It is logged and counted as `ujian`; a visitor's request can only come from the page. */
export function perintahPantauMinta(kx: Konteks, mentah: string, ujian: boolean): void {
  if (!ujian) throw new TabirRalat("pantau.ujian_wajib", {}, 2);
  const domain = namaDomain(mentah);
  if (!domain) throw new TabirRalat("pantau.domain_salah", {}, 2);
  const kunci = randomBytes(16).toString("hex");
  const stor = new StorPantau(kx.k.pantau);
  stor.sedia();
  stor.tulisPermintaan({ id: idKunci(kunci), domain, masa: iso(kx.sekarang()), sumber: "ujian" });
  cetak(kx, ["kunci"], [{ kunci }], { kunci });
}

/** The register, without domains. */
export function perintahPantauSenarai(kx: Konteks): void {
  const { aktif } = new StorPantau(kx.k.pantau).daftar();
  cetak(kx, ["did", "sumber", "panggilan", "tamat"], aktif.map((e) => ({
    did: e.did ?? kx.k.semak.agen, sumber: e.sumber, panggilan: e.panggilan, tamat: e.tamat,
  })));
}
