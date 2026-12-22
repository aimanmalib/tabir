// The three steps of one read, drawn beside the hero's pixel world: agent, Terminal 3 contract, Cloudflare. The request
// goes out in the watcher's colour and the answer comes back in the seal's green, as in the canvas. Static: the canvas is
// the page's one moving thing. Sprites are pixel rows; each letter is a class, so every colour stays in gaya.css.
import type { Terjemah } from "../../cli/src/bahasa.ts";
import { esc } from "./carta.ts";

const SPRIT = {
  ejen: [
    "..............",
    ".....hhhh.....",
    "....hhhhhh....",
    "....hsesesh...",
    ".....ssss.....",
    ".....bbbb.....",
    "....bbbbbb....",
    "...sbbbbbbs...",
    "....bbbbbb....",
    ".....dddd.....",
    ".....d..d.....",
    ".....d..d.....",
    "....dd..dd....",
    "..............",
  ],
  kontrak: [
    "iiiiiiiiiiiiii",
    ".uiiiiiiiiiiu.",
    ".uillllllllin.",
    ".nilmmmmmmliu.",
    ".uilmllllmlin.",
    ".nilmlmmlmliu.",
    ".uilmlmmlmlin.",
    ".nilmlmmlmliu.",
    ".uilmllllmlin.",
    ".nilmmmmmmliu.",
    ".uillllllllin.",
    ".niiiiiiiiiiu.",
    ".unununununun.",
    ".u.u.u.u.u.u..",
  ],
  cloudflare: [
    "..............",
    ".....kkkk.....",
    "....kllllk....",
    "..kkllllllkk..",
    ".kllllllllllk.",
    ".kllllllllllk.",
    "..kkkkkkkkkk..",
    "..............",
    ".gg.gg.gg.gg..",
    ".gg.gg.gg.gg..",
    "..............",
    ".gg.mm.gg.gg..",
    ".gg.mm.gg.gg..",
    "..............",
  ],
} as const;

/** One path per colour, runs of equal pixels joined, so a sprite is a handful of elements. */
export function sprit(baris: readonly string[]): string {
  const jalan = new Map<string, string>();
  baris.forEach((b, y) => {
    for (const m of b.matchAll(/([a-z])\1*/g))
      jalan.set(m[1]!, `${jalan.get(m[1]!) ?? ""}M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`);
  });
  const isi = [...jalan].map(([k, d]) => `<path class="p-${k}" d="${d}"/>`).join("");
  return `<svg class="rajah-sprit" viewBox="0 0 ${baris[0]!.length} ${baris.length}" aria-hidden="true" focusable="false" shape-rendering="crispEdges">${isi}</svg>`;
}

/** Two lanes to the next step: the request out, the answer back. The sentences say the same, so it is hidden from readers. */
const LORONG = '<span class="rajah-lorong" aria-hidden="true"><span class="pergi"></span><span class="pulang"></span></span>';

export function rajahAliran(o: { t: Terjemah }): string {
  const t = (k: string) => esc(o.t(k));
  const langkah = Object.keys(SPRIT) as (keyof typeof SPRIT)[];
  return `
  <figure class="rajah" data-rajah="aliran">
    <figcaption id="rajah-tajuk">${t("rajah.tajuk")}</figcaption>
    <ol aria-labelledby="rajah-tajuk">${langkah.map((k, i) =>
    `<li>${sprit(SPRIT[k])}${i < langkah.length - 1 ? LORONG : ""}<div class="rajah-teks"><b>${t(`rajah.${k}`)}</b><p>${t(`rajah.${k}_ayat`)}</p></div></li>`).join("")}</ol>
  </figure>`;
}
