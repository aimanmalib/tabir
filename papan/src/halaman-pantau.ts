// "Watch this domain" on the published pages (ADR-0027): the offer's data on the check page, the watch page
// (/check/watch/, /ms/check/watch/) that a link with a key opens, and the counts on the dashboard. The page itself
// holds no domain and no key: papan/src/pantau.js reads the key after the # and asks the service.
import type { KonfigPantau } from "../../cli/src/konfig.ts";
import { esc } from "./carta.ts";
import { LOKAL, tiraiDunia } from "./halaman.ts";
import { ayatDibuka, ayatUjian, dataKongsi, jsonSkrip, semakDibuka, teksKlien, type KonfigSemakHalaman, type PilihanSemakHalaman } from "./halaman-semak.ts";
import { bungkus } from "./kerangka.ts";
import type { DataPapan } from "./model.ts";

/** The part of the `pantau` config the pages need. */
export type KonfigPantauHalaman = Pick<KonfigPantau, "aktif" | "papar" | "selang_minit" | "tamat_hari"> & Partial<Pick<KonfigPantau, "dibuka">> &
  { telegram?: Pick<KonfigPantau["telegram"], "bot"> };

const KUNCI_TAWAR = ["butang", "butang_sibuk", "tawar_tajuk", "tawar_ayat", "tawar_simpan", "tawar_ada", "tawar_buka", "ringkas", "ringkas_ada"] as const;
const KUNCI_LAMAN = [
  "membuka", "tiada_kunci", "tunggu", "asal", "asal_ejen", "simpan", "seterusnya", "dijeda", "habis", "gagal_baca", "dihenti", "salin", "disalin",
  "salin_gagal", "tirai", "tirai_satu", "tirai_tiada", "ubah_tajuk", "ubah_tiada",
] as const;
const KUNCI_TELEGRAM = ["telegram_ayat", "telegram_ada", "telegram_tamat"] as const;
/** How often an open watch page asks for news. */
const ULANG_MS = 60_000;

type Pilihan = PilihanSemakHalaman;
/** Whether the pages know the watch at all: the service behind it answers, and the check it starts from is open. */
export const pantauDipapar = (o: Pick<Pilihan, "semak" | "pantau">): o is { semak: KonfigSemakHalaman; pantau: KonfigPantauHalaman } =>
  semakDibuka(o.semak) && o.pantau?.papar === true;
/** Whether a new watch can be asked for. With the switch off, pages already given out still open and can be stopped. */
export const pantauDibuka = (o: Pick<Pilihan, "semak" | "pantau">): boolean => pantauDipapar(o) && o.pantau.aktif;

function blokData(o: Pilihan, p: KonfigPantauHalaman, kunci: readonly string[], lain: object): string {
  const nilai = { minit: p.selang_minit, hari: p.tamat_hari };
  const teks = Object.fromEntries([...kunci.map((k) => [k, o.t(`pantau.${k}`, nilai)]), ["rangkaian", o.t("semak.rangkaian")]]);
  return `<script type="application/json" id="pantau-data">${jsonSkrip({ bahasa: o.bahasa, api: `${o.akar ?? ""}check/watch/api`, teks, ...lain })}</script>`;
}

/** On the check page: what the script needs to offer a watch under an answer. */
export const tawarPantau = (o: Pilihan): string => (o.pantau && pantauDibuka(o) ? blokData(o, o.pantau, KUNCI_TAWAR, { ke: "watch/" }) : "");

export function binaPantau(d: DataPapan, o: Pilihan): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const p = o.pantau;
  const papar = !!p && pantauDipapar(o);
  const nilai = { minit: p?.selang_minit ?? 0, hari: p?.tamat_hari ?? 0 };
  const bot = p?.telegram?.bot ?? "";
  const alat = !papar ? `<p class="semak-tutup">${t("pantau.tutup")}</p>` : `<div class="perlu-js">
  <p id="pantau-status" class="semak-status" role="status" aria-live="polite" tabindex="-1"></p>
  <p id="pantau-mula" hidden><a class="butang" href="../">${t("semak.wira_pautan")}</a></p>
  <div id="pantau-alat" class="pantau-alat" hidden>
    <p>${t("pantau.simpan_pautan")}</p>
    <button type="button" id="pantau-salin" class="butang">${t("pantau.salin")}</button>
    <button type="button" id="pantau-henti" class="butang butang-garis">${t("pantau.henti")}</button>
  </div>
  <div id="pantau-sahkan" class="pantau-sahkan" role="group" aria-label="${t("pantau.henti")}" hidden>
    <p>${t("pantau.sahkan")}</p>
    <button type="button" id="pantau-ya" class="butang butang-henti">${t("pantau.ya")}</button>
    <button type="button" id="pantau-tidak" class="butang butang-garis">${t("pantau.tidak")}</button>
  </div>
  ${bot ? `<div id="pantau-telegram" class="pantau-telegram" hidden>
    <p id="pantau-telegram-ayat"></p>
    <a id="pantau-telegram-buka" class="butang butang-garis" target="_blank" rel="noopener noreferrer">${t("pantau.telegram_butang")}</a>
  </div>` : ""}
  </div>
  <p class="tanpa-js">${t("pantau.tanpa_js")}</p>`;
  const utama = `<section class="wira wira-cek wira-pantau">
  <div class="wira-teks">
  <h1>${t("pantau.tajuk")}</h1>
  <p class="wira-sub">${papar ? t("pantau.sub", nilai) : ""}</p>
  ${alat}
  </div>
  <div class="wira-lukisan">${tiraiDunia(d, o)}</div>
</section>
${!papar ? "" : `<div id="pantau-hasil" class="pantau-hasil"></div>${o.urlAwam ? '\n<div id="pantau-kongsi" hidden></div>' : ""}
${blokData(o, p, [...KUNCI_LAMAN, ...(bot ? KUNCI_TELEGRAM : [])], { ...(bot ? { bot } : {}), hari: p.tamat_hari, ulang_ms: ULANG_MS, julat: o.semak!.cloudflare.julat, semak: teksKlien(o, o.semak!), ...dataKongsi(o, "pantau") })}`}`;
  return bungkus(o, {
    tajuk: "pantau.laman_tajuk", perihal: "pantau.laman_perihal", langkau: { kunci: "pantau.langkau", ke: "utama" },
    laluan: "check/watch/", nav: { href: "../", panjang: "semak.wira_pautan", pendek: "pantau.nav_pendek" }, rumah: "../../",
    utama, tersorok: true,
    kaki: `<div><p>${t("pantau.kaki")}</p></div>`,
  });
}

/** On the dashboard: domains watched for other people, with our own tests said apart. Nothing until the watch is offered. */
export function kiraanPantau(d: DataPapan, o: Pilihan): string {
  if (!pantauDipapar(o)) return "";
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const nombor = (n: number) => n.toLocaleString(LOKAL[o.bahasa]);
  const p = d.pantau;
  const ujian = ayatUjian(o, p?.ujian ?? 0);
  const isi = !p || p.permintaan === 0
    ? `<p>${ayatDibuka(o, o.pantau.dibuka)}${t("pantau.papan_kosong")}${ujian} <a href="check/">${t("semak.wira_pautan")}</a></p>`
    : `<dl class="grid-fakta kiraan-semak">${([
      ["pantau.papan_aktif", p.aktif, t(p.permintaan === 1 ? "pantau.papan_aktif_nota_satu" : "pantau.papan_aktif_nota", { n: nombor(p.permintaan) })],
      ["pantau.papan_panggilan", p.panggilan, t("pantau.papan_panggilan_nota", { hari: d.hari.length })],
      ["pantau.papan_kredit", p.kredit, t("pantau.papan_kredit_nota")],
    ] as const).map(([k, n, nota]) =>
      `<div class="fakta utama"><dt>${t(k)}</dt><dd class="angka">${nombor(n)}</dd><dd class="nota">${nota}</dd></div>`).join("")}</dl>${ujian ? `<p class="nota-jadual">${ujian.trim()}</p>` : ""}`;
  return `<section id="pantauan" class="bahagian"><h2>${t("pantau.papan_tajuk")}</h2><p class="sub">${t("pantau.papan_sub", { minit: o.pantau.selang_minit })}</p>${isi}</section>`;
}
