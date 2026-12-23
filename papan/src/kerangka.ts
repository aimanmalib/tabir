// The frame every published page shares: head (meta, share card, theme), header with brand and tools, footer, scripts.
// Page bodies come from halaman.ts (the dashboard) and jalankan.ts (the run page); text from papan/bahasa.
import type { Terjemah } from "../../cli/src/bahasa.ts";
import { esc } from "./carta.ts";

export interface PilihanKerangka {
  bahasa: "en" | "ms";
  t: Terjemah;
  css: string;
  /** Inline SVG brand mark (brand/logo.svg), shown before the name in the header. */
  tanda: string;
  /** Relative link to the same page in the other language. */
  pautanLain: string;
  /** Relative path from this page to the folder root ("", "../" or "../../"). */
  akar?: string;
  /** Public address with a trailing slash; "" = no share card. */
  urlAwam?: string;
  /** The large share image published beside the pages: its file name, pixel size (read from the PNG) and the language-file key of its description. */
  kadKongsi?: { fail: string; lebar: number; tinggi: number; alt?: string };
  /** The hero's pixel world script (papan/src/dunia.js), inlined; "" = the canvas stays still. */
  dunia?: string;
  /** The domain check script (papan/src/semak.js), inlined on pages that carry the check form. */
  skripSemak?: string;
  /** The domain watch script (papan/src/pantau.js), inlined on pages that carry its data block; it needs skripSemak first. */
  skripPantau?: string;
}

export interface IsiKerangka {
  /** Language-file keys for the title, description and skip link, and the skip link's target id. */
  tajuk: string;
  perihal: string;
  langkau: { kunci: string; ke: string };
  /** This page's path under the language root ("" or "run/"), for the share card's address. */
  laluan: string;
  /** Header link to the other page: its href relative to this page, and the language-file keys for its long and short label. */
  nav: { href: string; panjang: string; pendek: string };
  /** Home link on the brand, relative to this page. */
  rumah: string;
  utama: string;
  /** Keep the page out of search results: it means nothing without a personal link. */
  tersorok?: boolean;
  kaki: string;
}

export function bungkus(o: PilihanKerangka, b: IsiKerangka): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const akar = esc(o.akar ?? "");
  const url = o.urlAwam ?? "";
  const imej: NonNullable<PilihanKerangka["kadKongsi"]> = o.kadKongsi ?? { fail: "og.png", lebar: 512, tinggi: 512 };
  const kad = !url ? "" : `
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(url + (o.bahasa === "en" ? "" : "ms/") + b.laluan)}">
<meta property="og:image" content="${esc(url + imej.fail)}">
<meta property="og:image:width" content="${imej.lebar}">
<meta property="og:image:height" content="${imej.tinggi}">
<meta property="og:image:alt" content="${t(imej.alt ?? "laman.og_alt")}">
<meta name="twitter:image" content="${esc(url + imej.fail)}">`;
  // A wide image gets the large card; the square icon fallback keeps the small one.
  const jenisKad = url && imej.lebar > imej.tinggi ? "summary_large_image" : "summary";
  const pantau = b.utama.includes('id="pantau-data"');
  const semak = pantau || b.utama.includes('id="semak-borang"');
  const lain = o.bahasa === "en" ? "ms" : "en";
  return `<!doctype html>
<html lang="${o.bahasa}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t(b.tajuk)}</title>
<meta name="description" content="${t(b.perihal)}">
${b.tersorok ? '<meta name="robots" content="noindex">\n' : ""}<meta name="color-scheme" content="light dark">
<meta property="og:title" content="${t(b.tajuk)}">
<meta property="og:description" content="${t(b.perihal)}">
<meta property="og:locale" content="${o.bahasa === "en" ? "en_GB" : "ms_MY"}">
<meta name="twitter:card" content="${jenisKad}">${kad}
<link rel="icon" href="${akar}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${akar}og.png">
<link rel="alternate" hreflang="${lain}" href="${esc(o.pautanLain)}">
<script>document.documentElement.classList.add("js");try{var s=localStorage.getItem("tabir-tema");if(s)document.documentElement.dataset.tema=s}catch(e){}</script>
<style>${o.css}</style>
</head>
<body>
<a class="langkau" href="#${b.langkau.ke}">${t(b.langkau.kunci)}</a>
<header class="kepala">
  <p class="jenama"><a href="${esc(b.rumah)}">${o.tanda}<span>tabir</span></a></p>
  <nav class="alat">
    <a href="${esc(b.nav.href)}"><span class="panjang">${t(b.nav.panjang)}</span><span class="pendek">${t(b.nav.pendek)}</span></a>
    <a href="${esc(o.pautanLain)}" hreflang="${lain}" lang="${lain}"><span class="panjang">${t("laman.bahasa_lain")}</span><span class="pendek">${t("laman.bahasa_lain_pendek")}</span></a>
    <button type="button" id="tema" aria-label="${t("laman.tema")}" title="${t("laman.tema")}"><span class="ikon-tema" aria-hidden="true"></span></button>
  </nav>
</header>
<main id="utama">
${b.utama}
</main>
<footer class="kaki">${b.kaki}</footer>
${o.dunia ? `<script>${o.dunia}</script>\n` : ""}${o.skripSemak && semak ? `<script>${o.skripSemak}</script>\n` : ""}${o.skripPantau && pantau ? `<script>${o.skripPantau}</script>\n` : ""}<script>document.getElementById("tema").addEventListener("click",function(){var r=document.documentElement,g=r.dataset.tema||(matchMedia("(prefers-color-scheme: dark)").matches?"gelap":"cerah"),n=g==="gelap"?"cerah":"gelap";r.dataset.tema=n;try{localStorage.setItem("tabir-tema",n)}catch(e){}});</script>
</body>
</html>
`;
}
