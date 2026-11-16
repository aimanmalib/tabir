// Inline SVG for the daily calls chart: one narrow pleated column per day, one band per agent.
// Colours come from CSS classes (`.ej-<role>`), never from the SVG itself.
import type { DataPapan } from "./model.ts";

export const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const UKUR = { lebar: 40, bar: 20, tinggi: 220, atas: 22, bawah: 30, kiri: 56, kanan: 24, jurang: 1.5 };

/** Round a maximum up to a tidy axis value (1, 2, 5 × 10^n). */
export function siling(n: number): number {
  if (n <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 5, 10].find((m) => m * p >= n) ?? 10) * p;
}

export function svgCarta(
  d: DataPapan,
  o: { label: string; labelHari: (h: string) => string; dinafikan: string },
): string {
  const guna = d.guna ?? [];
  const jumlah = d.hari.map((_, i) => guna.reduce((a, g) => a + (g.sehari[i] ?? 0), 0));
  const atasPaksi = siling(Math.max(0, ...jumlah));
  const lebar = UKUR.kiri + d.hari.length * UKUR.lebar + UKUR.kanan;
  const tinggi = UKUR.atas + UKUR.tinggi + UKUR.bawah;
  const dasar = UKUR.atas + UKUR.tinggi;
  const skala = UKUR.tinggi / atasPaksi;
  const bahagian: string[] = [];

  for (const y of [0.5, 1]) {
    const py = (dasar - y * UKUR.tinggi).toFixed(1);
    bahagian.push(`<line class="garis-paksi" x1="${UKUR.kiri}" x2="${lebar}" y1="${py}" y2="${py}"/>`,
      `<text class="nilai-paksi" x="0" y="${(Number(py) + 5).toFixed(1)}">${y * atasPaksi}</text>`);
  }
  bahagian.push(`<line class="garis-dasar" x1="${UKUR.kiri}" x2="${lebar}" y1="${dasar}" y2="${dasar}"/>`);

  d.hari.forEach((h, i) => {
    const x = UKUR.kiri + i * UKUR.lebar + (UKUR.lebar - UKUR.bar) / 2;
    let y = dasar;
    const jalur: string[] = [];
    for (const g of guna) {
      const n = g.sehari[i] ?? 0;
      if (n <= 0) continue;
      const t = Math.max(n * skala - UKUR.jurang, 1.5);
      y -= n * skala;
      jalur.push(`<rect class="ej-${esc(g.peranan)}" x="${x}" y="${y.toFixed(1)}" width="${UKUR.bar}" height="${t.toFixed(1)}" rx="3"><title>${esc(o.labelHari(h))}: ${n}</title></rect>`);
    }
    if (jalur.length) bahagian.push(`<g class="lipatan">${jalur.join("")}<line class="kedut" x1="${x + UKUR.bar / 2}" x2="${x + UKUR.bar / 2}" y1="${y.toFixed(1)}" y2="${dasar}"/></g>`);
    const nafi = d.dinafikanSehari?.[i] ?? 0;
    if (nafi > 0) {
      bahagian.push(`<circle class="titik-nafi" cx="${x + UKUR.bar / 2}" cy="${(y - 8).toFixed(1)}" r="3.5"><title>${esc(o.labelHari(h))}: ${nafi} ${esc(o.dinafikan)}</title></circle>`);
    }
    const dariAkhir = d.hari.length - 1 - i;
    if (dariAkhir % 2 === 0) {
      // Every second day is labelled; on narrow screens CSS hides the in-between ones (`jarang`).
      const jarang = dariAkhir % 4 === 2 ? " jarang" : "";
      bahagian.push(`<text class="nilai-paksi${jarang}" x="${x + UKUR.bar / 2}" y="${tinggi - 8}" text-anchor="middle">${esc(o.labelHari(h))}</text>`);
    }
  });

  return `<svg class="carta" viewBox="0 0 ${lebar} ${tinggi}" role="img" aria-label="${esc(o.label)}" preserveAspectRatio="xMidYMid meet">${bahagian.join("")}</svg>`;
}
