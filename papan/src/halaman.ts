// One static page per language. All text comes from papan/bahasa; all colour from gaya.css.
import { binaAlat } from "./alat.ts";
import { esc, svgCarta } from "./carta.ts";
import { kiraanPantau, pantauDipapar, type KonfigPantauHalaman } from "./halaman-pantau.ts";
import { wiraSemak, type KonfigSemakHalaman } from "./halaman-semak.ts";
import { bungkus, type PilihanKerangka } from "./kerangka.ts";
import { KEPUTUSAN, type DataPapan } from "./model.ts";
import { rajahAliran } from "./rajah.ts";
import { ejenOperasi } from "./semak.ts";

export interface PilihanHalaman extends PilihanKerangka {
  /** Repository link; "" = not public yet, so no source link and no clone command. */
  pautanRepo: string;
  /** Walkthrough video link, its length as shown ("64 s") and its poster image beside the pages; no url = no video section. */
  video?: { url: string; tempoh: string; poster?: { fail: string; lebar: number; tinggi: number } };
  /** The public domain check's config; absent or not `aktif` = no form in the hero. */
  semak?: KonfigSemakHalaman;
  /** The domain watch's config; absent or not `papar` = the pages do not mention it. */
  pantau?: KonfigPantauHalaman;
}

export const LOKAL = { en: "en-GB", ms: "ms-MY" } as const;

/** The token scan sets the seal's colour, on every page that draws the world. */
const keadaanImbas = (d: DataPapan) => (!d.periksa ? "belum" : d.periksa.padanan === 0 ? "sifar" : "ada");

/** The hero's pixel world: a canvas fed counts only (role, calls, zones, refused), never a name, with a text legend. */
export function tiraiDunia(d: DataPapan, o: Pick<PilihanHalaman, "bahasa" | "t">): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const nombor = (n: number) => n.toLocaleString(LOKAL[o.bahasa]);
  const peranan = (p: string) => (o.t(`peranan.${p}`) === `peranan.${p}` ? esc(p) : t(`peranan.${p}`));
  // A desk for every agent; the agents of domains watched for other people share one more, with a lamp for each.
  const jaga = d.pantau?.aktif ?? 0;
  const meja = d.ejen.map((e) => ({ p: e.peranan, n: d.guna ? e.jumlah : 0, kiraan: d.guna ? t("dunia.panggilan", { n: nombor(e.jumlah) }) : t("fakta.tiada") }));
  const dunia = JSON.stringify({
    ejen: [...meja.map(({ p, n }) => ({ p, n })), ...(jaga ? [{ p: "pantau", n: d.pantau!.panggilan, b: jaga }] : [])], zon: d.zon ?? 0, nafi: d.dinafikan ?? 0,
  });
  const labelDunia = t("dunia.label", { ejen: nombor(meja.length + jaga), hari: nombor(d.hari.length) });
  const petunjukEjen = [...meja, ...(jaga ? [{ p: "pantau", kiraan: t(jaga === 1 ? "dunia.pantau_satu" : "dunia.pantau", { e: nombor(jaga), n: nombor(d.pantau!.panggilan) }) }] : [])]
    .map((e) => `<li class="ej-${esc(e.p)}"><span class="nama-ejen">${peranan(e.p)}</span> <span class="kiraan">${e.kiraan}</span></li>`).join("");
  return `
  <figure class="dunia wira-${keadaanImbas(d)}">
    <canvas id="dunia" width="192" height="104" role="img" aria-label="${labelDunia}" data-dunia="${esc(dunia)}">${labelDunia}</canvas>
    <figcaption>
      <ul class="dunia-ejen">${petunjukEjen}</ul>
      <p class="dunia-cf"><span class="meterai-kecil" aria-hidden="true"></span>${t("tirai.meterai")}. ${d.zon === null ? t("fakta.tiada") : t("tirai.zon", { n: nombor(d.zon) })}${d.akaun === null ? "" : `, ${t("tirai.akaun", { n: nombor(d.akaun) })}`}.</p>
    </figcaption>
  </figure>`;
}

/** How many agents there are and what they work on: the ones on the accounts, the public check's, and one for each watched domain. */
function ayatEjen(d: DataPapan, o: PilihanHalaman): string {
  const t = (k: string, n?: Record<string, string | number>) => esc(o.t(k, n));
  const nombor = (n: number) => n.toLocaleString(LOKAL[o.bahasa]);
  const operasi = ejenOperasi(d.ejen).length;
  const akaun = d.akaun === null ? "?" : nombor(d.akaun);
  const asas = operasi === d.ejen.length ? t("wira.ejen", { ejen: nombor(operasi), akaun })
    : t("wira.ejen_awam", { ejen: nombor(d.ejen.length), operasi: nombor(operasi), awam: nombor(d.ejen.length - operasi), akaun });
  return `${asas}${ayatJaga(d, o)}`;
}

/** The agents of watched domains, after a sentence about the others; nothing while the pages do not offer the watch. */
function ayatJaga(d: DataPapan, o: PilihanHalaman): string {
  if (!pantauDipapar(o)) return "";
  const n = d.pantau?.aktif ?? 0;
  return ` ${esc(o.t(n === 0 ? "wira.pantau" : n === 1 ? "wira.pantau_satu" : "wira.pantau_n", { n: n.toLocaleString(LOKAL[o.bahasa]) }))}`;
}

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

  const tirai = tiraiDunia(d, o);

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
    sm.sepadan ? '<path d="M3.5 8.5l3 3 6-7"/>' : '<path d="M8 3.5v5.5M8 12v.5"/>'}</svg><span>${t(!sm.sepadan ? "semakan.beza" : sm.pantau > 0 ? "semakan.sepadan_pantau" : "semakan.sepadan", {
    t3: nombor(sm.t3), log: nombor(sm.log), carta: nombor(sm.log - sm.pantau), pantau: nombor(sm.pantau), dari: labelHari(sm.dari), hingga: labelHari(sm.hingga) })}</span></p>`;

  // Refusals split by cause, counted from the log and the watcher's top-ups; no sentence is fixed in the page.
  const pn = d.penolakan;
  const sebabNafi = !pn ? [] : ([
    [pn.isi, t("fakta.dinafikan_isi")],
    [pn.kecil, pn.ukuran ? t("fakta.dinafikan_kecil_angka", { isi: nombor(pn.ukuran.isi) }) : t("fakta.dinafikan_kecil")],
    [pn.lain, t("fakta.dinafikan_lain")],
  ] as [number, string][]).filter(([n]) => n > 0);
  const notaNafi = sebabNafi.length === 0 ? "" : `<ul class="sebab-nafi">${sebabNafi.map(([n, ayat]) => `<li><b>${nombor(n)}</b> <span>${ayat}</span></li>`).join("")}</ul>`;

  const larian = d.larianTerakhir;
  const kr = d.kredit;
  // An empty zone is watched too: its first record is a change. Said only when every zone's records are known.
  const berekod = !d.zon_berekod || d.zon === null ? ""
    : ` ${d.zon_berekod === d.zon ? t("fakta.zon_berekod_semua") : t("fakta.zon_berekod", { n: nombor(d.zon_berekod) })}`;
  // Zones by owner: only with a valid owner list (papan.pemilikan); zones it does not name are said, not dropped.
  const pm = d.pemilikan;
  const pemilik = !pm ? "" : `<span class="pemilik-zon">${[t("fakta.pemilikan", { sendiri: nombor(pm.sendiri), klien: nombor(pm.klien) }),
    pm.tidak_dikelas > 0 ? t("fakta.pemilikan_lain", { n: nombor(pm.tidak_dikelas) }) : ""].filter(Boolean).join(" ")}</span>`;
  const fakta = [
    ["fakta.dinafikan", atauTiada(d.dinafikan), notaNafi, "nafi"],
    ["fakta.zon", atauTiada(d.zon), `${t("fakta.zon_nota")}${berekod}${pemilik}`, ""],
    ["fakta.akaun", atauTiada(d.akaun), t("fakta.akaun_nota"), ""],
    ["fakta.larian", larian ? t(`larian.${larian.status}`) : atauTiada(null), larian ? esc(masa(larian.masa)) : "", larian ? `larian-${larian.status}` : "", "teks"],
    ["fakta.kos", atauTiada(kr.kos), kr.kos === null ? "" : t("fakta.kos_nota", { hari: kr.diukur ? labelHari(kr.diukur) : "?" }), "kredit"],
    ["fakta.baki", atauTiada(kr.baki), kr.masa ? t("fakta.baki_nota", { masa: masa(kr.masa) }) : "", "kredit lebar"],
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

  // Credits: the estimate of what every agent used leads (the sum of the table's column) and says it is one, with what was
  // moved under it. An agent with calls and no measured cost would make the sum too small: then the moved figure leads.
  const pd = d.pindahan;
  const guna = d.ejen.some((e) => e.jumlah > 0 && e.anggaran === null) ? 0 : d.ejen.reduce((a, e) => a + (e.anggaran ?? 0), 0);
  const dipindah = !pd || pd.kali === 0 ? "" : t(`kredit.${guna ? "wira_nota" : "nota"}${pd.kali === 1 ? "_satu" : ""}`, {
    kredit: nombor(pd.kredit), kali: nombor(pd.kali), hari: nombor(nHari) });
  const kreditWira = !guna && !dipindah ? "" : `<dl class="wira-kredit"><div><dt>${t("kredit.tajuk")}</dt><dd class="angka">${nombor(guna || pd!.kredit)}</dd>${
    guna ? `<dd class="nota">${t("kredit.wira_anggaran", { hari: nombor(nHari) })}</dd>` : ""}${dipindah ? `<dd class="nota">${dipindah}</dd>` : ""}</div></dl>`;
  const tiada = `<span class="tiada">${t("kredit.tiada")}</span>`;
  const ks = d.semak?.kos;
  const notaSemak = !ks || ks.kredit === null ? "" : ` ${t("kredit.semak_nota", { kos: nombor(ks.kredit), hari: labelHari(ks.diukur) })}`;
  // On a phone each row is a block with its column names beside the figures (gaya.css), so the roles are written out.
  const sel = (kunci: string, nilai: string) => `<td role="cell" data-lajur="${t(kunci)}">${nilai}</td>`;
  const jadualKredit = !d.guna ? "" : `<div class="gulung jadual-kredit"><table role="table">
    <caption>${t("kredit.jadual")}</caption>
    <thead role="rowgroup"><tr role="row">${["ejen", "panggilan", "anggaran", "dipindah"].map((k) => `<th scope="col" role="columnheader">${t(`kredit.${k}`)}</th>`).join("")}</tr></thead>
    <tbody role="rowgroup">${d.ejen.map((e) => `<tr role="row" class="ej-${esc(e.peranan)}"><th scope="row" role="rowheader">${peranan(e.peranan)}</th>${sel("kredit.panggilan", nombor(e.jumlah))}${
      sel("kredit.anggaran", e.anggaran === null ? tiada : nombor(e.anggaran))}${sel("kredit.dipindah", e.dipindah === null ? tiada : nombor(e.dipindah))}</tr>`).join("")}</tbody>
  </table></div>
  <p class="nota-jadual">${kr.kos === null ? "" : `${t("kredit.anggaran_nota", { kos: nombor(kr.kos), hari: kr.diukur ? labelHari(kr.diukur) : "?" })} `}${t("kredit.dipindah_nota")}${notaSemak}</p>`;

  const senaraiEjen = d.ejen.map((e) =>
    `<li class="ej-${esc(e.peranan)}"><span class="nama-ejen">${peranan(e.peranan)}</span><code>${esc(e.did)}</code><span class="kiraan">${d.guna ? t("ejen.panggilan", { n: nombor(e.jumlah), hari: nHari }) : t("fakta.tiada")}</span></li>`).join("");

  // Outside operators funded on a written request (ADR-0020): shown only once there is one; their calls only when the log shows them.
  const op = d.operator;
  const operator = op.bilangan < 1 ? "" : `<p class="operator-luar">${t(op.bilangan === 1 ? "operator.baris_satu" : "operator.baris", { n: nombor(op.bilangan) })} ${
    op.did.map((x) => `<code>${esc(x)}</code>`).join(", ")}. ${op.panggilan === null ? t("operator.tiada_panggilan") : t("operator.panggilan", { n: nombor(op.panggilan), hari: nHari })} <a href="run/">${t("operator.pautan")}</a></p>`;
  const v = o.video;
  const labelVideo = !v ? "" : v.tempoh ? t("video.pautan", { tempoh: v.tempoh }) : t("video.pautan_sahaja");
  const video = !v?.url ? "" : `<section class="bahagian video"><h2>${t("video.tajuk")}</h2><p class="sub">${t("video.sub")}</p>
  <p><a class="${v.poster ? "video-poster" : "butang"}" href="${esc(v.url)}">${!v.poster ? labelVideo : `<img src="${esc((o.akar ?? "") + v.poster.fail)}" width="${v.poster.lebar}" height="${v.poster.tinggi}" alt="" loading="lazy" decoding="async"><span class="butang"><svg viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1v12l10-6z"/></svg>${labelVideo}</span>`}</a></p></section>`;
  return bungkus(o, {
    tajuk: "laman.tajuk", perihal: "laman.perihal", langkau: { kunci: "laman.langkau", ke: "angka" }, laluan: "",
    nav: { href: "run/", panjang: "jalankan.nav", pendek: "jalankan.nav_pendek" }, rumah: "./",
    utama: `${d.contoh ? `<p class="contoh" role="note">${t("contoh")}</p>` : ""}
<section class="wira">
  <div class="wira-teks">
  <h1>${wira}</h1>
  <p class="wira-sub">${t("wira.sub")}</p>
  ${wiraSemak(d, o)}
  <p class="wira-ejen">${ayatEjen(d, o)}</p>
  ${p ? `<p class="wira-semak">${t("wira.semak", { masa: masa(p.masa) })}</p>` : ""}
  ${kreditWira}
  </div>
  <div class="wira-lukisan">${tirai}${rajahAliran(o)}</div>
</section>
${binaAlat(d.alat, { t: o.t, nombor, zon: d.zon })}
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
<section class="bahagian"><h2>${t("ejen.tajuk")}</h2><p class="sub">${t("ejen.sub")}${ayatJaga(d, o)}</p><ul class="senarai-ejen">${identiti}${senaraiEjen}</ul>${operator}${jadualKredit}</section>
${kiraanPantau(d, o)}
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
</section>`,
    kaki: `<div><p>${t("kaki.dijana", { masa: masa(d.dijana) })}</p>${o.pautanRepo ? `<p><a href="${esc(o.pautanRepo)}">${t("kaki.repo")}</a></p>` : ""}</div>`,
  });
}
