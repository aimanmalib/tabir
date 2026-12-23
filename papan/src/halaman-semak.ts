// The public domain check on the published pages (ADR-0023): the form in the dashboard hero, and the check page
// (/check/, /ms/check/) with the answer, the visitor counts and the log receipts. The form posts with fetch from
// papan/src/semak.js (inlined); the page's own form-action stays 'none' and the input has no name, so the domain can
// never travel in an address. Text from papan/bahasa; the example name, limits and Cloudflare ranges from the config.
import type { KonfigSemak } from "../../cli/src/konfig.ts";
import { esc } from "./carta.ts";
import { LOKAL, tiraiDunia, type PilihanHalaman } from "./halaman.ts";
import { pantauDibuka, tawarPantau, type KonfigPantauHalaman } from "./halaman-pantau.ts";
import { contohSemak } from "./contoh-semak.ts";
import { bungkus } from "./kerangka.ts";
import type { DataPapan } from "./model.ts";

/** The part of the `semak` config the pages need. Absent = the check is not offered (form hidden). */
export type KonfigSemakHalaman = Pick<KonfigSemak, "aktif" | "contoh" | "cloudflare" | "had" | "mcp_papar" | "ulang"> & Partial<Pick<KonfigSemak, "dibuka" | "contoh_jawapan" | "spf_pembekal">>;

export interface PilihanSemakHalaman extends Omit<PilihanHalaman, "video"> {
  semak?: KonfigSemakHalaman;
  pantau?: KonfigPantauHalaman;
}

/** Sentences the browser script needs; the build fills what it knows (example, limits), the script the rest. */
const KUNCI_KLIEN = [
  "butang", "butang_sibuk", "kosong", "tunggu", "giliran", "rangkaian", "lambat", "masa", "simpan", "gagal", "waris",
  "label_nama", "label_alamat", "label_ipv6", "label_mel", "label_spf", "label_dmarc", "label_caa", "label_dnssec",
  "tiada_wujud", "alamat_tiada", "alamat_cf", "alamat_cf_satu", "alamat_nampak", "tanda_cf", "tanda_nampak",
  "mel_ada", "mel_ada_satu", "mel_menolak", "mel_tiada",
  "spf_fail", "spf_softfail", "spf_neutral", "spf_redirect", "spf_pass", "spf_tiada", "spf_berganda",
  "dmarc_reject", "dmarc_quarantine", "dmarc_none", "dmarc_tiada", "dmarc_berganda",
  "caa_tiada", "caa_tak_terhad", "caa_tiada_siapa", "caa_terhad", "caa_terhad_satu",
  "dnssec_ada", "dnssec_tiada", "tidak_diketahui",
] as const;

/** The sentences of the steps under an answer: only the check page carries them, since only an answer drawn there is the visitor's to fix. */
const KUNCI_LANGKAH = [
  "langkah_spf_tanpa", "langkah_spf_mel", "langkah_spf_pembekal", "langkah_dmarc_tanpa", "langkah_dmarc_mel", "langkah_caa",
  "langkah_semula", "semula", "salin", "salin_nama", "disalin", "salin_gagal",
] as const;

/** Whether the pages offer the check: only with a config that switches it on and names an example. */
export const semakDibuka = (s?: KonfigSemakHalaman): s is KonfigSemakHalaman => !!s && s.aktif === true && !!s.contoh;

/** JSON for a `<script type="application/json">` block: nothing in it can close the element. */
export const jsonSkrip = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

/** The sentences of an answer, for the browser script; what is kept of the name depends on whether it can be watched. */
export function teksKlien(o: Pick<PilihanSemakHalaman, "t" | "semak" | "pantau">, s: KonfigSemakHalaman): Record<string, string> {
  const nilai = { contoh: s.contoh, s: Math.ceil((s.had.jeda_ms + s.had.masa_ms) / 1000), hari: o.pantau?.tamat_hari ?? 0 };
  return Object.fromEntries(KUNCI_KLIEN.map((k) => [k, o.t(k === "simpan" && pantauDibuka(o) ? "semak.simpan_pantau" : `semak.${k}`, nilai)]));
}

/** The steps' sentences; "or press Watch" only while a watch can be asked for. */
export const teksLangkah = (o: Pick<PilihanSemakHalaman, "t" | "semak" | "pantau">): Record<string, string> =>
  Object.fromEntries(KUNCI_LANGKAH.map((k) => [k, o.t(k === "langkah_semula" && !pantauDibuka(o) ? "semak.langkah_semula_tanpa" : `semak.${k}`)]));

/**
 * What the Share button sends: a sentence and the check page's public address in the page's language. It is fixed here,
 * so neither the domain nor a watch's private link can get into it. Nothing without a public address.
 */
export function dataKongsi(o: Pick<PilihanSemakHalaman, "bahasa" | "t" | "urlAwam">, awalan: "semak" | "pantau"): { kongsi?: Record<"butang" | "wa" | "wa_url" | "ayat" | "teks", string> } {
  if (!o.urlAwam) return {};
  const url = `${o.urlAwam}${o.bahasa === "en" ? "" : "ms/"}check/`;
  const teks = o.t(`${awalan}.kongsi_teks`, { url });
  const wa_url = `https://wa.me/?text=${encodeURIComponent(teks)}`;
  return { kongsi: { butang: o.t("semak.kongsi"), wa: o.t("semak.kongsi_wa"), wa_url, ayat: o.t(`${awalan}.kongsi_ayat`), teks } };
}

/** The form and its data block. `ke` = hand the name to the check page there instead of checking in place. */
export function borangSemak(o: Pick<PilihanSemakHalaman, "bahasa" | "t" | "akar" | "semak" | "pantau" | "urlAwam">, s: KonfigSemakHalaman, ke?: string): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const data = {
    bahasa: o.bahasa,
    api: `${o.akar ?? ""}check/api`,
    ...(ke ? { ke } : { ...dataKongsi(o, "semak"), langkah: true, pembekal: s.spf_pembekal ?? [] }),
    // The client gives up a little after the service would: its own wait plus the pause before a check.
    masa_ms: s.had.masa_ms + s.had.jeda_ms + 10_000,
    ulang: s.ulang,
    julat: s.cloudflare.julat,
    teks: { ...teksKlien(o, s), ...(ke ? {} : teksLangkah(o)) },
  };
  return `<form id="semak-borang" class="semak-borang perlu-js" method="post" novalidate>
    <label for="semak-domain">${t("semak.label")}</label>
    <div class="semak-baris">
      <input id="semak-domain" type="text" inputmode="url" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="253" placeholder="${esc(s.contoh)}" aria-describedby="semak-petunjuk">
      <button type="submit" class="butang">${t("semak.butang")}</button>
    </div>
    <p id="semak-petunjuk" class="semak-petunjuk">${t("semak.petunjuk", { contoh: s.contoh })}</p>
    <p id="semak-status" class="semak-status" role="status" aria-live="polite" tabindex="-1"></p>${ke ? "" : `
    <button type="button" id="semak-batal" class="butang butang-garis" hidden>${t("semak.batal")}</button>`}
  </form>
  <script type="application/json" id="semak-data">${jsonSkrip(data)}</script>`;
}

/** Checks from outside, in one sentence. They are checks and not people, so no number of visitors is given (ADR-0033). */
const ayatKiraan = (o: Pick<PilihanSemakHalaman, "bahasa" | "t">, n: number): string =>
  o.t(n === 1 ? "semak.kiraan_luar_satu" : "semak.kiraan_luar", { n: n.toLocaleString(LOKAL[o.bahasa]) });

/** "22 to 23 December", or one day: from the day the check opened (or its first one) to the last check not counted by door. */
function julatHari(o: Pick<PilihanSemakHalaman, "bahasa" | "t">, dari: string, hingga: string): string {
  const tulis = (h: string, bulan: boolean) =>
    new Intl.DateTimeFormat(LOKAL[o.bahasa], { day: "numeric", ...(bulan ? { month: "long" } : {}), timeZone: "UTC" }).format(new Date(h));
  if (dari >= hingga) return tulis(hingga, true);
  return o.t("semak.julat", { dari: tulis(dari, dari.slice(0, 7) !== hingga.slice(0, 7)), hingga: tulis(hingga, true) });
}

/** The hero's invitation on the dashboard: one sentence, the form, and the counts so far. Empty while the check is off. */
export function wiraSemak(d: DataPapan, o: PilihanSemakHalaman): string {
  const s = o.semak;
  if (!semakDibuka(s)) return "";
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const n = d.semak?.semakan ?? 0;
  const kiraan = n > 0 ? `<p class="wira-cuba-kiraan"><a href="check/#kiraan">${esc(ayatKiraan(o, n))}</a></p>` : "";
  return `<div class="wira-cuba">
  <p class="wira-cuba-ayat">${t("semak.wira_ayat")}</p>
  ${borangSemak(o, s, "check/")}
  <p class="tanpa-js"><a class="butang" href="check/">${t("semak.wira_pautan")}</a></p>
  ${kiraan}
  </div>`;
}

/**
 * How an agent connects to the same check: one line of client settings. Shown only once the service answers there
 * (`semak.mcp_papar`), and only with a public address, since a client needs the full one.
 */
function sambungEjen(o: PilihanSemakHalaman): string {
  if (!semakDibuka(o.semak) || o.semak.mcp_papar !== true || !o.urlAwam) return "";
  const t = (k: string) => esc(o.t(k));
  const tetapan = JSON.stringify({ mcpServers: { tabir: { type: "http", url: `${o.urlAwam}check/mcp` } } });
  return `<section id="mcp" class="bahagian sambung-ejen">
  <h2>${t("semak.mcp_tajuk")}</h2>
  <p class="sub">${t("semak.mcp_sub")}</p>
  <pre><code>${esc(tetapan)}</code></pre>
  <p>${t("semak.mcp_had")}</p>
</section>
`;
}

/** "Open since 22 Dec", from a day in the config; "" without one. It stands where a count would still be zero. */
export function ayatDibuka(o: Pick<PilihanSemakHalaman, "bahasa" | "t">, hari?: string): string {
  if (!hari || !/^\d{4}-\d{2}-\d{2}$/.test(hari)) return "";
  return `${esc(o.t("semak.dibuka", { hari: new Intl.DateTimeFormat(LOKAL[o.bahasa], { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(hari)) }))} `;
}

/** Our own tests, said apart from other people's counts; "" when there were none. */
export const ayatUjian = (o: Pick<PilihanSemakHalaman, "bahasa" | "t">, n: number): string =>
  n === 0 ? "" : ` ${esc(o.t(n === 1 ? "pantau.papan_ujian_satu" : "pantau.papan_ujian", { n: n.toLocaleString(LOKAL[o.bahasa]) }))}`;

/** The check page. Without the check switched on it still shows the counts and receipts, with a sentence saying so. */
export function binaSemak(d: DataPapan, o: PilihanSemakHalaman): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const nombor = (n: number) => n.toLocaleString(LOKAL[o.bahasa]);
  const masa = (iso: string) => o.t("masa.utc", { masa: iso.slice(0, 16).replace("T", " ") });
  const s = o.semak;
  const buka = semakDibuka(s);
  const KOD = "\u0000";

  const borang = buka
    ? `${borangSemak(o, s)}
  <p class="tanpa-js">${t("semak.tanpa_js")}</p>`
    : `<p class="semak-tutup">${t("semak.tutup")}</p>`;

  const cara = `<section class="bahagian cara-semak">
  <h2>${t("semak.cara_tajuk")}</h2>
  <p>${t("semak.cara_ayat")}</p>${buka ? `
  <p>${t("semak.had", { sejam: nombor(s.had.sejam_pelawat), jeda: nombor(Math.round(s.had.jeda_ms / 1000)) })}</p>` : ""}
</section>
`;
  const ds = d.semak;
  const fakta = !ds || ds.semakan === 0
    ? `<p>${buka ? `${ayatDibuka(o, s.dibuka)}${t("semak.kiraan_buka")}` : t("semak.kiraan_tiada")}${ayatUjian(o, ds?.ujian ?? 0)}</p>`
    : `<p>${esc(ayatKiraan(o, ds.semakan))}</p>
  <dl class="grid-fakta kiraan-semak">${([
    [t("semak.kiraan_web"), ds.web, "", "utama"],
    [t("semak.kiraan_mcp"), ds.mcp, "", "utama"],
    ...(ds.sebelum > 0 && ds.sebelum_hingga
      ? [[t("semak.kiraan_sebelum", { julat: julatHari(o, s?.dibuka || ds.mula, ds.sebelum_hingga) }), ds.sebelum, "", "utama"]] : []),
    [t("semak.kiraan_ujian"), ds.ujian, t("semak.kiraan_ujian_nota"), "ujian"],
  ] as [string, number, string, string][]).map(([label, n, nota, kelas]) =>
    `<div class="fakta ${kelas}"><dt>${label}</dt><dd class="angka">${nombor(n)}</dd>${nota ? `<dd class="nota">${nota}</dd>` : ""}</div>`).join("")}</dl>`;

  const baris = ds?.baris ?? [];
  const resit = baris.length === 0
    ? `<p class="tiada">${t("semak.resit_kosong")}</p>`
    : `<ol class="resit">${baris.map((b) =>
      `<li aria-label="${t("semak.resit_label", { seq: b.seq_no, masa: masa(b.masa) })}"><span class="resit-seq">#${esc(String(b.seq_no))}</span><time datetime="${esc(b.masa)}">${esc(masa(b.masa))}</time></li>`).join("")}</ol>`;

  const utama = `<section class="wira wira-cek">
  <div class="wira-teks">
  <h1>${t("semak.tajuk")}</h1>
  <p class="wira-sub">${t("semak.sub")}</p>
  ${borang}
  </div>
  <div class="wira-lukisan">${tiraiDunia(d, o)}</div>
</section>
${tawarPantau(o)}<div id="semak-hasil" class="semak-hasil" tabindex="-1" hidden></div>
${buka ? contohSemak(o, s) : ""}${cara}${sambungEjen(o)}<section id="kiraan" class="bahagian kiraan">
  <h2>${t("semak.kiraan_tajuk")}</h2>
  <p class="sub">${t("semak.kiraan_sub")}</p>
  ${fakta}
  <h3>${t("semak.resit_tajuk")}</h3>
  <p class="sub">${t("semak.resit_sub", { arahan: KOD }).replace(KOD, "<code>tabir log</code>")}</p>
  ${resit}
</section>`;
  return bungkus(o, {
    tajuk: "semak.laman_tajuk", perihal: "semak.laman_perihal", langkau: { kunci: "semak.langkau", ke: buka ? "semak-domain" : "kiraan" },
    laluan: "check/", nav: { href: "../", panjang: "jalankan.nav_papan", pendek: "jalankan.nav_papan_pendek" }, rumah: "../",
    utama,
    kaki: `<div><p>${t("kaki.dijana", { masa: masa(d.dijana) })}</p></div>`,
  });
}
