// One static page per language. All text comes from papan/bahasa; all colour from gaya.css.
import type { Terjemah } from "../../cli/src/bahasa.ts";
import { esc, svgCarta } from "./carta.ts";
import { KEPUTUSAN, type DataPapan } from "./model.ts";

export interface PilihanHalaman {
  bahasa: "en" | "ms";
  t: Terjemah;
  css: string;
  /** Inline SVG brand mark (brand/logo.svg), shown before the name in the header. */
  tanda: string;
  /** Relative link to the same page in the other language. */
  pautanLain: string;
  /** Repository link; "" = not public yet, so no source link and no clone command. */
  pautanRepo: string;
  /** Relative path from this page to the folder root ("" or "../"). */
  akar?: string;
  /** Public address with a trailing slash; "" = no share card. */
  urlAwam?: string;
  /** The large share image published beside the pages: its file name and pixel size (read from the PNG). */
  kadKongsi?: { fail: string; lebar: number; tinggi: number };
  /** The hero's pixel world script (papan/src/dunia.js), inlined; "" = the canvas stays still. */
  dunia?: string;
  /** Walkthrough video link and its length as shown ("75 s"); no url = no video section. */
  video?: { url: string; tempoh: string };
}

const LOKAL = { en: "en-GB", ms: "ms-MY" } as const;

export function bina(d: DataPapan, o: PilihanHalaman): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const nombor = (n: number) => n.toLocaleString(LOKAL[o.bahasa]);
  const masa = (iso: string) =>
    o.t("masa.utc", { masa: iso.slice(0, 16).replace("T", " ") });
  const labelHari = (h: string) =>
    new Intl.DateTimeFormat(LOKAL[o.bahasa], { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(h));
  const atauTiada = (n: number | null) => (n === null ? `<span class="tiada">${t("fakta.tiada")}</span>` : nombor(n));
  const peranan = (p: string) => (o.t(`peranan.${p}`) === `peranan.${p}` ? esc(p) : t(`peranan.${p}`));

  // Hero: the token scan result is the claim the whole page stands on.
  const p = d.periksa;
  const wira = !p ? t("wira.belum") : p.padanan === 0 ? t("wira.sifar") : t("wira.ada", { n: nombor(p.padanan) });
  const keadaanWira = !p ? "belum" : p.padanan === 0 ? "sifar" : "ada";

  // The hero is a pixel world on a canvas; it gets counts only (role, calls, zones, refused), never a name.
  const dunia = JSON.stringify({
    ejen: d.ejen.map((e) => ({ p: e.peranan, n: d.guna ? e.jumlah : 0 })), zon: d.zon ?? 0, nafi: d.dinafikan ?? 0,
  });
  const labelDunia = t("dunia.label", { ejen: nombor(d.ejen.length), hari: nombor(d.hari.length) });
  const petunjukEjen = d.ejen.map((e) =>
    `<li class="ej-${esc(e.peranan)}"><span class="nama-ejen">${peranan(e.peranan)}</span> <span class="kiraan">${d.guna ? t("dunia.panggilan", { n: nombor(e.jumlah) }) : t("fakta.tiada")}</span></li>`).join("");
  const tirai = `
  <figure class="dunia">
    <canvas id="dunia" width="192" height="104" role="img" aria-label="${labelDunia}" data-dunia="${esc(dunia)}">${labelDunia}</canvas>
    <figcaption>
      <ul class="dunia-ejen">${petunjukEjen}</ul>
      <p class="dunia-cf"><span class="meterai-kecil" aria-hidden="true"></span>${t("tirai.meterai")}. ${d.zon === null ? t("fakta.tiada") : t("tirai.zon", { n: nombor(d.zon) })}${d.akaun === null ? "" : `, ${t("tirai.akaun", { n: nombor(d.akaun) })}`}.</p>
    </figcaption>
  </figure>`;

  const jumlahSehari = d.hari.map((_, i) => (d.guna ?? []).reduce((a, g) => a + (g.sehari[i] ?? 0), 0));
  const maks = Math.max(0, ...jumlahSehari);
  const carta = !d.guna
    ? `<p class="tiada">${t("fakta.tiada")}</p>`
    : maks === 0
      ? `<p>${t("carta.kosong", { n: d.hari.length })}</p>`
      : `${svgCarta(d, { label: o.t("carta.label", { n: d.hari.length, max: maks }), labelHari, dinafikan: o.t("carta.dinafikan") })}
    <ul class="petunjuk">${d.guna.map((g) => `<li class="ej-${esc(g.peranan)}">${peranan(g.peranan)}</li>`).join("")}<li class="nafi">${t("carta.dinafikan")}</li></ul>
    <details class="jadual-carta"><summary>${t("carta.jadual")}</summary><div class="gulung"><table>
      <thead><tr><th scope="col">${t("carta.hari")}</th>${d.guna.map((g) => `<th scope="col">${peranan(g.peranan)}</th>`).join("")}<th scope="col">${t("carta.dinafikan")}</th><th scope="col">${t("carta.jumlah")}</th></tr></thead>
      <tbody>${d.hari.map((h, i) => `<tr><th scope="row">${esc(labelHari(h))}</th>${d.guna!.map((g) => `<td>${nombor(g.sehari[i] ?? 0)}</td>`).join("")}<td>${nombor(d.dinafikanSehari?.[i] ?? 0)}</td><td>${nombor(jumlahSehari[i] ?? 0)}</td></tr>`).join("")}</tbody>
    </table></div></details>`;

  // Why the chart starts where it does: the watcher's first run, from its own run log.
  const m = d.mula;
  const mula = !m || !d.guna ? "" : `<p class="mula">${t("carta.mula", { hari: labelHari(m.hari) })}${
    m.sampai && m.dijeda > 0 && m.bakiMaks !== null
      ? ` ${t(m.dijeda === 1 ? "carta.mula_jeda_satu" : "carta.mula_jeda", { sampai: labelHari(m.sampai), baki: nombor(m.bakiMaks), n: nombor(m.dijeda) })}` : ""}</p>`;

  // Terminal 3's own count beside the log the chart is drawn from (whole UTC days).
  const sm = d.semakan;
  const semakan = !sm ? "" : `<p class="semakan semakan-${sm.sepadan ? "sama" : "beza"}"><svg class="ikon-semak" viewBox="0 0 16 16" aria-hidden="true">${
    sm.sepadan ? '<path d="M3.5 8.5l3 3 6-7"/>' : '<path d="M8 3.5v5.5M8 12v.5"/>'}</svg><span>${t(sm.sepadan ? "semakan.sepadan" : "semakan.beza", {
    t3: nombor(sm.t3), log: nombor(sm.log), dari: labelHari(sm.dari), hingga: labelHari(sm.hingga) })}</span></p>`;

  // Refusals split by cause, counted from the log and the watcher's top-ups; no sentence is fixed in the page.
  const pn = d.penolakan;
  const notaNafi = !pn ? "" : [
    pn.isi > 0 ? t("fakta.dinafikan_isi", { n: nombor(pn.isi) }) : "",
    pn.kecil > 0 ? (pn.ukuran
      ? t("fakta.dinafikan_kecil_angka", { n: nombor(pn.kecil), isi: nombor(pn.ukuran.isi), perlu: nombor(pn.ukuran.perlu) })
      : t("fakta.dinafikan_kecil", { n: nombor(pn.kecil) })) : "",
    pn.lain > 0 ? t("fakta.dinafikan_lain", { n: nombor(pn.lain) }) : "",
  ].filter(Boolean).join(" ");

  const larian = d.larianTerakhir;
  const kr = d.kredit;
  const fakta = [
    ["fakta.dinafikan", atauTiada(d.dinafikan), notaNafi, "nafi"],
    ["fakta.zon", atauTiada(d.zon), t("fakta.zon_nota"), ""],
    ["fakta.akaun", atauTiada(d.akaun), t("fakta.akaun_nota"), ""],
    ["fakta.larian", larian ? t(`larian.${larian.status}`) : atauTiada(null), larian ? esc(masa(larian.masa)) : "", larian ? `larian-${larian.status}` : "", "teks"],
    ["fakta.kos", atauTiada(kr.kos), kr.kos === null ? "" : t("fakta.kos_nota", { hari: kr.diukur ? labelHari(kr.diukur) : "?" }), "kredit"],
    ["fakta.baki", atauTiada(kr.baki), kr.masa ? t("fakta.baki_nota", { masa: masa(kr.masa) }) : "", "kredit"],
  ].map(([k, nilai, nota, kelas, jenis]) =>
    `<div class="fakta ${kelas}"><dt>${t(k!)}</dt><dd class="${jenis ? `angka ${jenis}` : "angka"}">${nilai}</dd><dd class="nota">${nota}</dd></div>`).join("");

  const pr = d.perubahan;
  const nHari = d.hari.length;
  const perubahan = !pr
    ? `<p class="tiada">${t("fakta.tiada")}</p>`
    : pr.jumlah === 0
      ? `<p>${t("perubahan.kosong", { hari: nHari })}</p>`
      : `<p class="sub">${t("perubahan.sub", { n: nombor(pr.jumlah), hari: nHari })}</p>
    <div class="pecahan" aria-hidden="true">${KEPUTUSAN.filter((k) => pr[k] > 0).map((k) => `<span class="kep-${k}" style="flex-grow:${pr[k]}"></span>`).join("")}</div>
    <dl class="senarai-kep">${KEPUTUSAN.map((k) => `<div class="kep-${k}"><dt>${t(`keputusan.${k}`)}</dt><dd>${nombor(pr[k])}</dd></div>`).join("")}</dl>`;

  const identiti = (["org", "penyewa"] as const).flatMap((jenis) => {
    const did = d.identiti[jenis];
    return did ? [`<li class="identiti"><span class="nama-ejen">${t(`identiti.${jenis}`)}</span><code>${esc(did)}</code><span class="kiraan">${t(`identiti.${jenis}_nota`)}</span></li>`] : [];
  }).join("");
  const KOD = "\u0000";
  const FAIL = "\u0001";
  const semakSendiri = !d.terakhir ? "" : `<p>${t("kaedah.semak", {
    seq: d.terakhir.seq_no, masa: masa(d.terakhir.masa), arahan: KOD }).replace(KOD, "<code>tabir log</code>")}</p>`;
  const akar = esc(o.akar ?? "");
  const url = o.urlAwam ?? "";
  const imej = o.kadKongsi ?? { fail: "og.png", lebar: 512, tinggi: 512 };
  const kad = !url ? "" : `
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(url + (o.bahasa === "en" ? "" : "ms/"))}">
<meta property="og:image" content="${esc(url + imej.fail)}">
<meta property="og:image:width" content="${imej.lebar}">
<meta property="og:image:height" content="${imej.tinggi}">
<meta property="og:image:alt" content="${t("laman.og_alt")}">
<meta name="twitter:image" content="${esc(url + imej.fail)}">`;
  // A wide image gets the large card; the square icon fallback keeps the small one.
  const jenisKad = url && imej.lebar > imej.tinggi ? "summary_large_image" : "summary";

  // Credits: what was actually moved to the agents leads; the estimate (calls × measured cost) is labelled as one.
  const pd = d.pindahan;
  const kreditWira = !pd || pd.kali === 0 ? "" : `<dl class="wira-kredit"><div><dt>${t("kredit.tajuk")}</dt><dd class="angka">${nombor(pd.kredit)}</dd><dd class="nota">${
    t(pd.kali === 1 ? "kredit.nota_satu" : "kredit.nota", { kali: nombor(pd.kali), hari: nombor(nHari) })}</dd></div></dl>`;
  const tiada = `<span class="tiada">${t("kredit.tiada")}</span>`;
  const jadualKredit = !d.guna ? "" : `<div class="gulung jadual-kredit"><table>
    <caption>${t("kredit.jadual")}</caption>
    <thead><tr><th scope="col">${t("kredit.ejen")}</th><th scope="col">${t("kredit.panggilan")}</th><th scope="col">${t("kredit.anggaran")}</th><th scope="col">${t("kredit.dipindah")}</th></tr></thead>
    <tbody>${d.ejen.map((e) => `<tr class="ej-${esc(e.peranan)}"><th scope="row">${peranan(e.peranan)}</th><td>${nombor(e.jumlah)}</td><td>${e.anggaran === null ? tiada : nombor(e.anggaran)}</td><td>${e.dipindah === null ? tiada : nombor(e.dipindah)}</td></tr>`).join("")}</tbody>
  </table></div>
  <p class="nota-jadual">${kr.kos === null ? "" : `${t("kredit.anggaran_nota", { kos: nombor(kr.kos), hari: kr.diukur ? labelHari(kr.diukur) : "?" })} `}${t("kredit.dipindah_nota")}</p>`;

  const senaraiEjen = d.ejen.map((e) =>
    `<li class="ej-${esc(e.peranan)}"><span class="nama-ejen">${peranan(e.peranan)}</span><code>${esc(e.did)}</code><span class="kiraan">${d.guna ? t("ejen.panggilan", { n: nombor(e.jumlah), hari: nHari }) : t("fakta.tiada")}</span></li>`).join("");

  const v = o.video;
  const video = !v?.url ? "" : `<section class="bahagian video"><h2>${t("video.tajuk")}</h2><p class="sub">${t("video.sub")}</p>
  <p><a class="butang" href="${esc(v.url)}">${t("video.pautan", { tempoh: v.tempoh })}</a></p></section>`;
  const lain = o.bahasa === "en" ? "ms" : "en";
  return `<!doctype html>
<html lang="${o.bahasa}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t("laman.tajuk")}</title>
<meta name="description" content="${t("laman.perihal")}">
<meta name="color-scheme" content="light dark">
<meta property="og:title" content="${t("laman.tajuk")}">
<meta property="og:description" content="${t("laman.perihal")}">
<meta property="og:locale" content="${o.bahasa === "en" ? "en_GB" : "ms_MY"}">
<meta name="twitter:card" content="${jenisKad}">${kad}
<link rel="icon" href="${akar}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${akar}og.png">
<link rel="alternate" hreflang="${lain}" href="${esc(o.pautanLain)}">
<script>try{var s=localStorage.getItem("tabir-tema");if(s)document.documentElement.dataset.tema=s}catch(e){}</script>
<style>${o.css}</style>
</head>
<body>
<a class="langkau" href="#angka">${t("laman.langkau")}</a>
<header class="kepala">
  <p class="jenama">${o.tanda}<span>tabir</span></p>
  <nav class="alat">
    <a href="${esc(o.pautanLain)}" hreflang="${lain}" lang="${lain}"><span class="panjang">${t("laman.bahasa_lain")}</span><span class="pendek">${t("laman.bahasa_lain_pendek")}</span></a>
    <button type="button" id="tema" aria-label="${t("laman.tema")}" title="${t("laman.tema")}"><span class="ikon-tema" aria-hidden="true"></span></button>
  </nav>
</header>
<main>
${d.contoh ? `<p class="contoh" role="note">${t("contoh")}</p>` : ""}
<section class="wira wira-${keadaanWira}">
  <div class="wira-teks">
  <h1>${wira}</h1>
  <p class="wira-sub">${t("wira.sub", { ejen: nombor(d.ejen.length), akaun: d.akaun === null ? "?" : nombor(d.akaun) })}</p>
  ${p ? `<p class="wira-semak">${t("wira.semak", { masa: masa(p.masa) })}</p>` : ""}
  ${kreditWira}
  </div>
  <div class="wira-lukisan">${tirai}</div>
</section>
${video}
<section id="angka" class="bahagian">
  <h2>${t("carta.tajuk")}</h2>
  <p class="sub">${t("carta.sub", { n: nHari })}</p>
  ${carta}
  ${mula}
  ${semakan}
</section>
<section class="bahagian"><dl class="grid-fakta">${fakta}</dl></section>
<section class="bahagian"><h2>${t("perubahan.tajuk")}</h2>${perubahan}</section>
<section class="bahagian"><h2>${t("ejen.tajuk")}</h2><p class="sub">${t("ejen.sub")}</p><ul class="senarai-ejen">${identiti}${senaraiEjen}</ul>${jadualKredit}</section>
${!o.pautanRepo ? "" : `<section class="bahagian cuba"><h2>${t("cuba.tajuk")}</h2>
  <p class="sub">${t("cuba.sub")}</p>
  <pre><code>git clone ${esc(o.pautanRepo)} &amp;&amp; cd tabir
bash demo/run.sh</code></pre>
  <p>${t("cuba.perlu")}</p>
  <p>${t("cuba.sebenar", { arahan: KOD }).replace(KOD, "<code>tabir rahsia meterai</code>")}</p>
</section>`}
<section class="bahagian soalan"><h2>${t("soalan.tajuk")}</h2>
  ${[1, 2, 3, 4, 5].map((n) => `<details><summary>${t(`soalan.${n}.s`)}</summary><p>${t(`soalan.${n}.j`, { arahan: KOD, fail: FAIL }).replace(KOD, "<code>tabir log</code>").replace(FAIL, `<a href="${akar}data.json">data.json</a>`)}</p></details>`).join("\n  ")}
</section>
<section class="bahagian kaedah"><h2>${t("kaedah.tajuk")}</h2>
  <p>${t("kaedah.sebenar")}</p>
  <p>${t("kaedah.kekerapan", { dns: nombor(d.kekerapan.dns_minit), tetapan: nombor(d.kekerapan.tetapan_jam) })}</p>
  <p>${t("kaedah.sumber")}</p>
  ${semakSendiri}
  <p>${t("kaedah.data", { fail: KOD }).replace(KOD, `<a href="${akar}data.json">data.json</a>`)}</p>
  <p>${t("kaedah.privasi")}</p>
</section>
</main>
<footer class="kaki"><div><p>${t("kaki.dijana", { masa: masa(d.dijana) })}</p>${o.pautanRepo ? `<p><a href="${esc(o.pautanRepo)}">${t("kaki.repo")}</a></p>` : ""}</div></footer>
${o.dunia ? `<script>${o.dunia}</script>\n` : ""}<script>document.getElementById("tema").addEventListener("click",function(){var r=document.documentElement,g=r.dataset.tema||(matchMedia("(prefers-color-scheme: dark)").matches?"gelap":"cerah"),n=g==="gelap"?"cerah":"gelap";r.dataset.tema=n;try{localStorage.setItem("tabir-tema",n)}catch(e){}});</script>
</body>
</html>
`;
}
