// As much of a document as the browser scripts touch, for running them whole in a test.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

export class Nod {
  anak: Nod[] = [];
  disabled = false;
  hidden = false;
  className = "";
  value = "";
  atribut: Record<string, string> = {};
  fokus = 0;
  nama: string;
  private kata = "";
  private pendengar: Record<string, (ev: object) => void> = {};
  constructor(nama: string) { this.nama = nama; }
  get textContent(): string { return this.kata + this.anak.map((a) => a.textContent).join(" "); }
  set textContent(v: string) { this.kata = v; this.anak = []; }
  appendChild(n: Nod) { this.anak.push(n); }
  setAttribute(k: string, v: string) { this.atribut[k] = v; }
  removeAttribute(k: string) { delete this.atribut[k]; }
  addEventListener(n: string, f: (ev: object) => void) { this.pendengar[n] = f; }
  focus() { this.fokus++; }
  scrollIntoView() { /* nothing to scroll */ }
  querySelector(nama: string): Nod | null { return this.cari(nama)[0] ?? null; }
  cari(nama: string): Nod[] { return this.anak.flatMap((a) => (a.nama === nama ? [a] : a.cari(nama))); }
  /** Fire an event; nothing listening = nothing happens. */
  cetus(n: string) { this.pendengar[n]?.({ preventDefault: () => undefined }); }
  tekan() { this.cetus("click"); }
}

export const cipta = { createElement: (n: string) => new Nod(n), createElementNS: (_: string, n: string) => new Nod(n) };

/** Web storage over a plain object. */
export const stor = (isi: Record<string, string>) => ({
  getItem: (n: string) => isi[n] ?? null,
  setItem: (n: string, v: string) => { isi[n] = v; },
  removeItem: (n: string) => { delete isi[n]; },
});

/** Run browser scripts of `papan/src` in one shared context. */
export function jalankan<T extends object>(fail: string[], ctx: T): T {
  runInNewContext(fail.map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n"), ctx);
  return ctx;
}
