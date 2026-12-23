// The page for an address that does not exist (404.html, ms/404.html): one sentence with two ways on, beside the pixel
// world. nginx serves it at any depth, so every link starts at the site's root, and the status stays 404.
import { esc } from "./carta.ts";
import { tiraiDunia, type PilihanHalaman } from "./halaman.ts";
import { bungkus } from "./kerangka.ts";
import type { DataPapan } from "./model.ts";

const SEMAK = "\u0000";
const PAPAN = "\u0001";

export interface PilihanTiada extends Omit<PilihanHalaman, "video" | "akar"> {
  /** The site's root as a path that starts and ends with "/". */
  akar: string;
}

export function binaTiada(d: DataPapan, o: PilihanTiada): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const rumah = `${o.akar}${o.bahasa === "en" ? "" : "ms/"}`;
  const ayat = t("tiada.ayat", { semak: SEMAK, papan: PAPAN })
    .replace(SEMAK, `<a href="${esc(rumah)}check/">${t("tiada.semak")}</a>`)
    .replace(PAPAN, `<a href="${esc(rumah)}">${t("tiada.papan")}</a>`);
  return bungkus(o, {
    tajuk: "tiada.laman_tajuk", perihal: "tiada.tajuk", langkau: { kunci: "tiada.langkau", ke: "ke-mana" }, laluan: "404.html",
    nav: { href: `${rumah}run/`, panjang: "jalankan.nav", pendek: "jalankan.nav_pendek" }, rumah, tersorok: true,
    utama: `<section class="wira wira-tiada">
  <div class="wira-teks">
  <h1>${t("tiada.tajuk")}</h1>
  <p id="ke-mana" class="wira-sub">${ayat}</p>
  </div>
  <div class="wira-lukisan">${tiraiDunia(d, o)}</div>
</section>`,
    kaki: `<div><p>${t("kaki.dijana", { masa: o.t("masa.utc", { masa: d.dijana.slice(0, 16).replace("T", " ") }) })}</p></div>`,
  });
}
