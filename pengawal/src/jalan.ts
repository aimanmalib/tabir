// One watcher run: list zones per account, read every DNS page, normalise,
// compare with the baseline, record and hand each change to `siasat`, then
// move the baseline. Settings (minimum TLS) on their own, slower schedule.
// A failure marks the run failed. Two refusals are tried again, both capped in
// the config: an agent out of credit (ADR-0014) and the per-minute limit (ADR-0029).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { penterjemah, pilihBahasa, type Terjemah } from "../../cli/src/bahasa.ts";
import { semuaHalaman, zon } from "../../cli/src/cf.ts";
import { KontrakRalat, KreditRalat, TabirRalat, type T3Klien } from "../../cli/src/klien.ts";
import { klienHadMinit } from "../../cli/src/had-minit.ts";
import { muat, type Konfig } from "../../cli/src/konfig.ts";
import type { Konteks } from "../../cli/src/konteks.ts";
import { OlokKlien } from "../../cli/src/olok.ts";
import { banding, normalkan, susun } from "./beza.ts";
import { klienIsiSendiri, nilaiBaki, pecahAkaun } from "./dana.ts";
import { diabai, mestiKelabu, muatDasar, tlsDiBawah, type Dasar } from "./dasar.ts";
import { pemberitahuKonfig, type Pemberitahu, type Tahap } from "./notify.ts";
import { BarisanSiasat, type PelancarSiasat } from "./pelancar.ts";
import { Stor, type Larian, type Perubahan, type StatePengawal } from "./sejarah.ts";
import { jalankanProses, siasat } from "./siasat.ts";
import { failBarisan, prosesBarisan } from "./triage.ts";

export interface PilihanLarian {
  k: Konfig;
  env: NodeJS.ProcessEnv;
  t: Terjemah;
  klien: T3Klien;
  beritahu: Pemberitahu;
  pelancar: PelancarSiasat;
  sekarang: () => number;
  tidur: (ms: number) => Promise<void>;
  tulis: (teks: string) => void;
  tulisRalat: (teks: string) => void;
}

const MINIT = 60_000;

function sudahTiba(terakhir: string | undefined, kini: number, selangMs: number, toleransiMs: number): boolean {
  return !terakhir || kini - Date.parse(terakhir) >= selangMs - toleransiMs;
}

function huraiRalat(t: Terjemah, e: unknown): string {
  if (e instanceof KontrakRalat) return e.butiran ? `${e.kod}: ${e.butiran}` : e.kod;
  if (e instanceof TabirRalat) return t(e.kunci, e.nilai);
  return e instanceof Error ? e.message : String(e);
}

export async function larian(o: PilihanLarian): Promise<Larian> {
  const { k, t } = o;
  const stor = new Stor(k.state);
  const st: StatePengawal = stor.bacaState();
  const dasar: Dasar = muatDasar(k.pengawal.dasar_fail);
  const mula = o.sekarang();
  const id = new Date(mula).toISOString();
  const toleransi = k.jadual.toleransi_minit * MINIT;
  const dnsPerlu = sudahTiba(st.dns_terakhir, mula, k.jadual.dns_minit * MINIT, toleransi);
  const tetapanPerlu = sudahTiba(st.tetapan_terakhir, mula, k.jadual.tetapan_jam * 60 * MINIT, toleransi);
  const l: Larian = { id, mula: id, tamat: id, status: "ok", zon: 0, rekod: 0, perubahan: 0 };
  if (!dnsPerlu && !tetapanPerlu) {
    l.status = "dilangkau";
    return l;
  }

  const hantar = async (mesej: string, tahap: Tahap) => {
    try {
      await o.beritahu(mesej, tahap);
    } catch (e) {
      o.tulisRalat(t("pengawal.notify_gagal", { tahap, ralat: e instanceof Error ? e.message : String(e) }));
    }
  };
  const hari = id.slice(0, 10);
  const langkau = (sebab: string): Larian => {
    l.status = "dilangkau";
    l.sebab = sebab;
    l.tamat = new Date(o.sekarang()).toISOString();
    stor.tambahLarian(l);
    stor.tulisState(st);
    return l;
  };

  // Accounts without a sealed read token are skipped before any Terminal 3 call, named once.
  const { aktif, tanpa } = pecahAkaun(k);
  const tanpaKunci = tanpa.join(",");
  if (tanpa.length > 0 && st.akaun_tanpa_meterai !== tanpaKunci) {
    await hantar(t("pengawal.akaun_tanpa_meterai", { akaun: tanpa.join(", "), n: tanpa.length, jumlah: k.akaun.length }), "info");
  }
  if (tanpaKunci) st.akaun_tanpa_meterai = tanpaKunci;
  else delete st.akaun_tanpa_meterai;
  if (k.akaun.length > 0 && aktif.length === 0) return langkau("meterai");

  // One balance read per run; a failed read does not stop the run (the calls themselves would fail).
  let baki: number | null = null;
  try {
    baki = await o.klien.bakiPenyewa();
  } catch (e) {
    o.tulisRalat(t("pengawal.baki_gagal", { ralat: huraiRalat(t, e) }));
  }
  if (baki !== null) l.baki = baki;
  const tahapBaki = nilaiBaki(baki, k.dana);
  if (tahapBaki === "henti" || tahapBaki === "amaran") {
    const dihantar = st.amaran_baki ?? {};
    if (dihantar[tahapBaki] !== hari) {
      const had = tahapBaki === "henti" ? k.dana.henti_baki : k.dana.amaran_baki;
      await hantar(t(`pengawal.baki_${tahapBaki}`, { baki: Math.floor(baki ?? 0), had }), "warn");
      st.amaran_baki = { ...dihantar, [tahapBaki]: hari };
    }
  }
  if (tahapBaki === "henti") return langkau("baki");
  // The agent ran dry and could not be topped up: wait, with no call, until the tenant has more credit.
  if (st.kredit_ejen && (baki === null || baki <= st.kredit_ejen.baki)) {
    const dihantar = st.amaran_baki ?? {};
    if (dihantar.kredit_ejen !== hari) {
      await hantar(t("pengawal.kredit_ejen_tunggu", {
        agen: k.pengawal.agen, baki: Math.floor(baki ?? st.kredit_ejen.baki), henti_baki: k.dana.henti_baki,
      }), "warn");
      st.amaran_baki = { ...dihantar, kredit_ejen: hari };
    }
    return langkau("kredit_ejen");
  }

  const agen = k.pengawal.agen;
  const asli = klienHadMinit(o.klien, {
    maks: k.pengawal.had_maks, tunggu: () => o.tidur(k.pengawal.had_tunggu_ms),
    dicatat: (kali) => {
      l.had_minit = kali;
      o.tulis(t("pengawal.had_minit", { kali, saat: Math.round(k.pengawal.had_tunggu_ms / 1000) }));
    },
  });
  const klien = k.pengawal.isi_sendiri
    ? klienIsiSendiri(asli, {
      isi: k.dana.isi, maks: k.pengawal.isi_maks, baki, henti_baki: k.dana.henti_baki, tunggu: () => o.tidur(k.pengawal.isi_tunggu_ms),
      dicatat: (i) => {
        l.isi = i;
        o.tulis(t("pengawal.isi_sendiri", { agen, jumlah: k.dana.isi, perlu: i.perlu }));
      },
    })
    : asli;
  const kx: Konteks = {
    k, t, klien, json: true, env: o.env, agenBendera: agen, tulis: o.tulis,
    bacaRahsia: () => Promise.reject(new Error("no secret input in the watcher")), sekarang: o.sekarang,
  };
  let panggilan = 0;
  const jeda = async () => {
    if (panggilan++ > 0 && k.pengawal.jeda_ms > 0) await o.tidur(k.pengawal.jeda_ms);
  };
  let asasBaharu = 0;
  try {
    if (aktif.length === 0) throw new TabirRalat("ralat.tiada_akaun");
    const semua = [];
    for (const akaun of aktif) {
      await jeda();
      semua.push(...(await zon(kx, akaun, agen)));
    }
    l.zon = semua.length;
    const tls = { ...(st.tls ?? {}) };
    let tlsRendah = 0;
    for (const z of semua) {
      if (dnsPerlu) {
        await jeda();
        const mentah = (await semuaHalaman(kx, agen, z.akaun, `zones/${z.id}/dns_records`)) as Record<string, unknown>[];
        const rekod = susun(mentah.map(normalkan).filter((r) => !diabai(dasar, r.nama, r.jenis)));
        l.rekod += rekod.length;
        const asas = stor.bacaAsas(z.id);
        if (asas) {
          for (const b of banding(asas.rekod, rekod)) {
            const nama = (b.selepas ?? b.sebelum)?.nama ?? "";
            const p: Perubahan = {
              ...b, masa: new Date(o.sekarang()).toISOString(), larian: id,
              akaun: z.akaun, zon_id: z.id, zon: z.name, mesti_kelabu: mestiKelabu(dasar, nama),
            };
            stor.tambahSejarah(p);
            l.perubahan++;
            const jadiOren = b.selepas?.proxied === true && mestiKelabu(dasar, b.selepas.nama) &&
              !(b.sebelum?.proxied === true && mestiKelabu(dasar, b.sebelum.nama));
            if (jadiOren && b.selepas) {
              // Does not wait for triage: a proxied grey name breaks long connections now.
              await hantar(t("pengawal.kelabu_oren", {
                nama: b.selepas.nama, jenis: b.selepas.jenis, zon: z.name, akaun: z.akaun,
              }), "critical");
            }
            await o.pelancar.lancar(p);
          }
        } else {
          asasBaharu++;
        }
        // Baseline moves only after every change above is recorded and handed on.
        stor.tulisAsas({ zon_id: z.id, zon: z.name, akaun: z.akaun, dikemas: id, rekod });
      }
      if (tetapanPerlu) {
        await jeda();
        const r = await klien.cfBaca(agen, { akaun: z.akaun, laluan: `zones/${z.id}/settings`, peranan: agen });
        if (!r.success) throw new TabirRalat("ralat.cf_gagal", { ralat: JSON.stringify(r.errors) });
        const tetapan = (Array.isArray(r.result) ? r.result : []) as Record<string, unknown>[];
        const nilai = String(tetapan.find((s) => s.id === "min_tls_version")?.value ?? "");
        const min = dasar.tls_min[z.akaun];
        if (nilai && min && tlsDiBawah(nilai, min)) {
          tlsRendah++;
          if (tls[z.id] !== nilai) {
            await hantar(t("pengawal.tls_rendah", { zon: z.name, akaun: z.akaun, nilai, min }), "warn");
          }
        }
        if (nilai) tls[z.id] = nilai;
      }
    }
    if (tetapanPerlu) {
      l.tetapan = { zon: semua.length, tls_di_bawah: tlsRendah };
      st.tls = tls;
      st.tetapan_terakhir = id;
    }
    if (dnsPerlu) {
      st.dns_terakhir = id;
      if (semua.length > 0 && asasBaharu === semua.length) l.status = "asas";
    }
    delete st.kredit_ejen;
  } catch (e) {
    l.status = "gagal";
    l.sebab = huraiRalat(t, e);
    // Pause only when this run could not top the agent up; a run that did leaves the next one to try.
    if (e instanceof KreditRalat && baki !== null && !l.isi) st.kredit_ejen = { baki, masa: id };
  }
  l.tamat = new Date(o.sekarang()).toISOString();
  stor.tambahLarian(l);

  if (l.status === "gagal") {
    const n = k.pengawal.gagal_berturut;
    const akhir = stor.larianAkhir(500).filter((x) => x.status !== "dilangkau");
    let mulaGagal = akhir.length;
    while (mulaGagal > 0 && akhir[mulaGagal - 1]?.status === "gagal") mulaGagal--;
    const berturut = akhir.length - mulaGagal;
    if (berturut >= n && st.amaran_gagal_hari !== hari) {
      await hantar(t("pengawal.gagal_berturut", { masa: akhir[mulaGagal]?.mula ?? id }), "warn");
      st.amaran_gagal_hari = hari;
    }
  }
  stor.tulisState(st);
  return l;
}

/**
 * Run `kerja` with a mark in place, so the public check (ADR-0029) slows down:
 * both draw on the tenant's one per-minute limit. The mark is a courtesy: if it
 * cannot be written the watcher runs all the same.
 */
export async function denganTanda<T>(fail: string, tulisRalat: (s: string) => void, kerja: () => Promise<T>): Promise<T> {
  const cuba = (buat: () => void) => {
    try {
      buat();
    } catch (e) {
      tulisRalat(e instanceof Error ? e.message : String(e));
    }
  };
  cuba(() => {
    mkdirSync(dirname(fail), { recursive: true, mode: 0o700 });
    writeFileSync(fail, `${new Date().toISOString()}\n`);
  });
  try {
    return await kerja();
  } finally {
    cuba(() => rmSync(fail, { force: true }));
  }
}

/** Process entry used by jalan.js: real config, real notifier, queue launcher. */
export async function jalanProses(env: NodeJS.ProcessEnv): Promise<number> {
  const tulis = (s: string) => process.stdout.write(s + "\n");
  const tulisRalat = (s: string) => process.stderr.write(s + "\n");
  const k = muat(env);
  const t = penterjemah(pilihBahasa({ TABIR_BAHASA: env.TABIR_BAHASA || k.bahasa }));
  let klien: T3Klien;
  if (env.TABIR_OLOK === "1") {
    klien = new OlokKlien();
  } else {
    const { T3nKlien } = await import("../../cli/src/t3n.ts");
    klien = new T3nKlien(k);
  }
  const beritahu = pemberitahuKonfig(k.notify.arahan, k.notify.had_ms, env, tulisRalat);
  const l = await denganTanda(k.semak.laluan.fail, tulisRalat, () => larian({
    k, env, t, klien, tulis, tulisRalat, beritahu,
    pelancar: new BarisanSiasat(failBarisan(k)),
    sekarang: Date.now,
    tidur: (ms) => new Promise((r) => setTimeout(r, ms)),
  }));
  // Triage after the run (also after a skipped or failed one: the queue may hold earlier changes).
  const tr = await prosesBarisan({
    k, t, beritahu, sekarang: Date.now, tulisRalat,
    siasat: (p) => siasat({ k: k.siasat, bahasa: env.TABIR_BAHASA || k.bahasa, state: k.state, env, jalankan: jalankanProses }, p),
  });
  if (tr.disiasat + tr.gagal + tr.lebihan > 0 || tr.baki > 0) tulis(t("siasat.ringkasan", { ...tr }));
  if (l.status === "dilangkau" && l.sebab) {
    tulis(t(`pengawal.dilangkau_${l.sebab}`, { henti_baki: k.dana.henti_baki }));
    return 0;
  }
  if (l.status === "dilangkau") {
    tulis(t("pengawal.dilangkau", { dns_minit: k.jadual.dns_minit, tetapan_jam: k.jadual.tetapan_jam }));
    return 0;
  }
  if (l.status === "gagal") {
    tulisRalat(t("pengawal.gagal", { sebab: l.sebab ?? "" }));
    return 1;
  }
  tulis(t(`pengawal.ringkasan_${l.status}`, { zon: l.zon, rekod: l.rekod, perubahan: l.perubahan }));
  return 0;
}
