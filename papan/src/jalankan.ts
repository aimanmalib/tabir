// The run page (/run/, /ms/run/): how an outside operator runs Tabir on their own Cloudflare and asks for
// starting credits (ADR-0020). Same frame and pixel world as the dashboard; all text from papan/bahasa.
import { esc } from "./carta.ts";
import { semakDibuka } from "./halaman-semak.ts";
import { LOKAL, tiraiDunia, type PilihanHalaman } from "./halaman.ts";
import { bungkus } from "./kerangka.ts";
import type { DataPapan } from "./model.ts";

export interface PilihanJalankan extends Omit<PilihanHalaman, "video"> {
  /** Credits sent once to each operator (config `operator.kredit`); undefined = no figure on the page. */
  kredit?: number;
  /** Free credits a new tenant claims from Terminal 3 itself (config `operator.tuntut`). */
  tuntut?: { kredit: number; url: string };
  /** Planned opening day of the repository (YYYY-MM-DD); shown only until that day is over. */
  repoDibuka?: string;
  /** Measured credits of one read and the day it was measured (config `papan.kos_baca`). */
  kosBaca?: { kredit: number | null; diukur: string };
}

const KOD = "\u0000";

/** The GitHub issue form for a credit request, when the repository is public; "" otherwise. */
export function pautanBorang(pautanRepo: string): string {
  return /^https:\/\/github\.com\/[^/\s]+\/[^/\s]+$/.test(pautanRepo)
    ? `${pautanRepo}/issues/new?template=operator.yml` : "";
}

export function binaJalankan(d: DataPapan, o: PilihanJalankan): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const kod = (k: string, arahan: string) => t(k, { arahan: KOD }).replace(KOD, `<code>${esc(arahan)}</code>`);
  const nombor = (n: number) => n.toLocaleString(LOKAL[o.bahasa]);
  const hari = (h: string, tahun = false) => new Intl.DateTimeFormat(LOKAL[o.bahasa], {
    day: "numeric", month: "long", ...(tahun ? { year: "numeric" as const } : {}), timeZone: "UTC" }).format(new Date(h));
  const tuntut = o.tuntut
    ? `${t("jalankan.langkah.penyewa", { kredit: nombor(o.tuntut.kredit) })} <a href="${esc(o.tuntut.url)}">${t("jalankan.langkah.penyewa_pautan")}</a>`
    : "";
  const kos = o.kosBaca;
  // Two significant figures: the cost is one measurement, so the page does not pretend to more.
  const bacaan = !o.kredit || !kos?.kredit ? "" : `<p>${t("jalankan.minta.bacaan", {
    kos: nombor(kos.kredit), hari: hari(kos.diukur, true), n: nombor(Number((o.kredit / kos.kredit).toPrecision(2))) })}</p>`;
  const dibuka = o.repoDibuka && d.dijana.slice(0, 10) <= o.repoDibuka ? o.repoDibuka : "";
  const cuba = semakDibuka(o.semak)
    ? `<p>${t("jalankan.cuba")}</p><p><a class="butang" href="../check/">${t("jalankan.cuba_butang")}</a></p>` : "";
  const borang = pautanBorang(o.pautanRepo);
  const langkah = [
    tuntut,
    kod("jalankan.langkah.kontrak", "tabir init --t3"),
    kod("jalankan.langkah.token", "tabir rahsia meterai"),
  ].filter(Boolean).map((x) => `<li>${x}</li>`).join("");
  const minta = borang
    ? `<p><a class="butang" href="${esc(borang)}">${t("jalankan.minta.borang")}</a></p><p class="nota">${t("jalankan.minta.atau")}</p>`
    : `<p>${t("jalankan.minta.kumpulan")}</p>`;
  const repo = o.pautanRepo
    ? `<p><a href="${esc(o.pautanRepo)}">${t("jalankan.kod.pautan")}</a></p>`
    : `<p class="nota">${dibuka ? t("jalankan.kod.tarikh", { tarikh: hari(dibuka) }) : t("jalankan.kod.belum")}</p>`;
  const utama = `<section class="wira wira-jalankan">
  <div class="wira-teks">
  <h1>${t("jalankan.tajuk")}</h1>
  <p class="wira-sub">${t("jalankan.sub")}</p>
  ${cuba}
  </div>
  <div class="wira-lukisan">${tiraiDunia(d, o)}</div>
</section>
<section id="siapa" class="bahagian jalankan"><h2>${t("jalankan.siapa.tajuk")}</h2><p>${t("jalankan.siapa.teks")}</p></section>
<section class="bahagian jalankan"><h2>${t("jalankan.apa.tajuk")}</h2><ol class="langkah">${langkah}</ol>${repo}</section>
<section class="bahagian jalankan"><h2>${t("jalankan.minta.tajuk")}</h2>
  <p>${o.kredit === undefined ? t("jalankan.minta.teks_umum") : t("jalankan.minta.teks", { kredit: nombor(o.kredit) })}</p>
  ${bacaan}
  <p>${t("jalankan.minta.ahli")}</p>
  ${minta}
</section>
<section class="bahagian jalankan"><h2>${t("jalankan.rekod.tajuk")}</h2><p>${t("jalankan.rekod.teks")}</p>
  <p>${t(d.operator.bilangan === 0 ? "jalankan.rekod.sifar" : "jalankan.rekod.kini", { n: nombor(d.operator.bilangan) })}</p></section>`;
  return bungkus(o, {
    tajuk: "jalankan.laman_tajuk", perihal: "jalankan.laman_perihal", langkau: { kunci: "jalankan.langkau", ke: "siapa" },
    laluan: "run/", nav: { href: "../", panjang: "jalankan.nav_papan", pendek: "jalankan.nav_papan_pendek" }, rumah: "../",
    utama,
    kaki: `<div><p>${t("kaki.dijana", { masa: o.t("masa.utc", { masa: d.dijana.slice(0, 16).replace("T", " ") }) })}</p></div>`,
  });
}
