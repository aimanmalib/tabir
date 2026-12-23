// The example under the check form: what public DNS said about the example name on one day, from the config
// (`semak.contoh_jawapan`). It is read and explained by the page's own script (papan/src/semak.js), run here at build
// time, so the example can never say something a real answer would not. Plain HTML: it is there without JavaScript, and
// the script hides it when a real answer arrives. Addresses are counted, not listed.
import { runInNewContext } from "node:vm";
import { esc } from "./carta.ts";
import { teksKlien, teksLangkah, type KonfigSemakHalaman, type PilihanSemakHalaman } from "./halaman-semak.ts";
import { LOKAL } from "./halaman.ts";

interface Skrip {
  tafsir(s: unknown, teks: Record<string, string>, julat: string[]): { kunci: string; keadaan: string; ayat: string }[];
  langkah(s: unknown, teks: Record<string, string>, pembekal: unknown[]): Record<string, { ayat: string } | undefined>;
  LAKAR: Record<string, string>;
}

const berkod = (teks: string) => teks.split("`").map((x, i) => (i % 2 ? `<code>${esc(x)}</code>` : esc(x))).join("");

export function contohSemak(o: PilihanSemakHalaman, s: KonfigSemakHalaman): string {
  const c = s.contoh_jawapan;
  if (!c || c.domain !== s.contoh || !o.skripSemak) return "";
  const ctx: { TabirSemak?: Skrip } = {};
  runInNewContext(o.skripSemak, ctx);
  const k = ctx.TabirSemak!;
  const teks = { ...teksKlien(o, s), ...teksLangkah(o) };
  const betul = k.langkah(c.semakan, teks, s.spf_pembekal ?? []);
  const hari = new Intl.DateTimeFormat(LOKAL[o.bahasa], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(c.hari));
  const baris = k.tafsir(c.semakan, teks, s.cloudflare.julat).map((b) => {
    const l = betul[b.kunci];
    return `<div class="hasil-baris k-${b.keadaan}"><dt>${esc(teks[`label_${b.kunci}`] ?? b.kunci)}</dt><dd><p class="hasil-ayat"><svg class="ikon-semak" viewBox="0 0 16 16" aria-hidden="true"><path d="${k.LAKAR[b.keadaan]}"/></svg><span>${esc(b.ayat)}</span></p>${l ? `<div class="langkah-rekod"><p>${berkod(l.ayat)}</p></div>` : ""}</dd></div>`;
  });
  return `<section id="semak-contoh" class="semak-hasil semak-contoh" aria-labelledby="semak-contoh-tajuk">
  <div class="hasil-kepala">
    <h2 id="semak-contoh-tajuk"><span class="lencana">${esc(o.t("semak.contoh_tanda"))}</span> <span class="hasil-nama">${esc(c.domain)}</span></h2>
    <p class="hasil-masa">${esc(o.t("semak.contoh_masa", { hari }))}</p>
  </div>
  <dl class="hasil-senarai">${baris.join("")}</dl>
</section>
`;
}
