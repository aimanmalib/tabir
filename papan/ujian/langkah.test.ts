// The steps under an answer (ADR-0034): the right one for each missing record, never a strict one for a domain that
// has mail to lose, the copy buttons, Check again, and the example that leaves when a real answer arrives.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import lalai from "../../cli/lalai.json" with { type: "json" };
import type { SemakRespons } from "../../cli/src/klien.ts";
import type { KonfigPantauHalaman } from "../src/halaman-pantau.ts";
import type { KonfigSemakHalaman } from "../src/halaman-semak.ts";
import { janaKeluaran } from "../src/jana.ts";
import type { Sumber } from "../src/model.ts";
import { cipta, jalankan, Nod, stor } from "./dom-olok.ts";

type Langkah = { ayat: string; salin: { label: string; nilai: string }[] };
type Cfg = { langkah?: boolean; pembekal: { nama: string; nilai: string }[]; teks: Record<string, string>; ulang: object };
const CONTOH = JSON.parse(readFileSync(new URL("../../contoh/papan-sumber.json", import.meta.url), "utf8")) as Sumber;
const PANTAU: KonfigPantauHalaman = { aktif: true, papar: true, selang_minit: 60, tamat_hari: 30 };
const muka = (semak: object = {}, pantau = PANTAU) => Object.fromEntries(janaKeluaran(CONTOH, {
  papan: { hari: 14, pautan_repo: "https://github.com/example/tabir" },
  semak: { ...lalai.semak, aktif: true, ...semak } as KonfigSemakHalaman, pantau,
}).map((f) => [f.fail, String(f.isi)]));
const cfg = (html: string) => JSON.parse(/id="semak-data">([^<]*)</.exec(html)![1]!) as Cfg;
const SIAP = muka();
const MUKA = { en: SIAP["check/index.html"]!, ms: SIAP["ms/check/index.html"]! };
const skrip = jalankan(["semak.js"], {}) as unknown as { TabirSemak: { langkah: (s: unknown, t: object, p: unknown) => Record<"spf" | "dmarc" | "caa", Langkah | undefined> } };
const langkah = (s: Partial<SemakRespons>, b: "en" | "ms" = "en") => {
  const c = cfg(MUKA[b]);
  return skrip.TabirSemak.langkah({ wujud: true, pertanyaan: 9, gagal: [], ...s }, c.teks, c.pembekal);
};
const TIADA = { spf: { status: "tiada" }, dmarc: { status: "tiada" }, caa: { status: "tiada" } } as const;
const KETAT = /p=reject|v=spf1 -all/;

describe("the step for a missing record", () => {
  it.each(["en", "ms"] as const)("%s: never offers p=reject or a bare -all to a domain that takes mail, or may", (b) => {
    for (const mel of [{ status: "ada", pelayan: ["mx1.example.net"] }, { status: "tidak_diketahui" }, undefined] as SemakRespons["mel"][]) {
      const l = langkah({ ...TIADA, mel }, b);
      expect(l.dmarc!.salin.map((x) => x.nilai)).toEqual(["v=DMARC1; p=none"]);
      expect(l.spf!.salin.map((x) => x.nilai)).toEqual(lalai.semak.spf_pembekal.map((p) => p.nilai));
      expect(JSON.stringify(l)).not.toMatch(KETAT);
    }
  });

  it("offers the strict records to a domain that takes no mail", () => {
    for (const status of ["tiada", "menolak"] as const) {
      const l = langkah({ ...TIADA, mel: { status } });
      expect(l.spf!.salin).toEqual([{ label: "Copy the record", nilai: "v=spf1 -all" }]);
      expect(l.dmarc!.salin).toEqual([{ label: "Copy the record", nilai: "v=DMARC1; p=reject" }]);
    }
    expect(langkah({ ...TIADA, mel: { status: "tiada" }, spf: { status: "ada", dasar: "fail" } }).dmarc!.ayat).toContain("p=reject");
  });

  it("keeps p=none for a domain without a mail server whose SPF record may let one send", () => {
    for (const spf of [{ status: "ada", dasar: "softfail" }, { status: "ada", dasar: "redirect" }, { status: "berganda" }, { status: "tidak_diketahui" }] as SemakRespons["spf"][])
      expect(JSON.stringify(langkah({ ...TIADA, mel: { status: "tiada" }, spf })), JSON.stringify(spf)).not.toMatch(KETAT);
  });

  it("says who the mail provider's line is for, and gives a certificate record no line to copy", () => {
    const l = langkah({ ...TIADA, mel: { status: "ada", pelayan: ["mx1.example.net"] } });
    expect(l.spf!.ayat.replaceAll("`", "")).toBe("Ask your mail provider for its SPF line. Google Workspace uses v=spf1 include:_spf.google.com ~all. Microsoft 365 uses v=spf1 include:spf.protection.outlook.com -all.");
    expect(l.spf!.salin.map((x) => x.label)).toEqual(["Copy for Google Workspace", "Copy for Microsoft 365"]);
    expect(l.caa!.salin).toEqual([]);
  });

  it("has none for a record that is there, broken or unread, nor for a name that does not exist", () => {
    for (const status of ["ada", "berganda", "tidak_diketahui"] as const)
      expect(langkah({ mel: { status: "tiada" }, spf: { status, dasar: "fail" }, dmarc: { status, dasar: "none" }, caa: { status } })).toEqual({});
    expect(langkah({ ...TIADA, wujud: false })).toEqual({});
  });

  it("names Watch only while a watch can be asked for, and stays off the dashboard and the watch page", () => {
    expect(cfg(MUKA.en).teks.langkah_semula).toBe("Added it? {semula}. Or press Watch and the page shows when the record appears.");
    expect(cfg(muka({}, { ...PANTAU, aktif: false })["check/index.html"]!).teks.langkah_semula).toBe("Added it? {semula}.");
    expect(cfg(SIAP["index.html"]!).langkah).toBeUndefined();
    expect(SIAP["check/watch/index.html"]).not.toContain(`"langkah_dmarc_mel":`);
  });
});

describe("on the page", () => {
  /** The check page after one answer; `disalin` collects what was copied, `dihantar` the names asked for. */
  async function semak(salin: (t: string) => Promise<void> = () => Promise.resolve()) {
    const n: Record<string, Nod> = Object.fromEntries(["semak-data", "semak-borang", "semak-status", "semak-hasil", "semak-batal", "semak-contoh"].map((id) => [id, new Nod(id)]));
    n["semak-data"]!.textContent = JSON.stringify(cfg(MUKA.en));
    const medan = new Nod("input");
    n["semak-borang"]!.anak = [medan, new Nod("button")];
    const dihantar: string[] = [];
    const sebelum: boolean[] = [];
    jalankan(["semak.js"], {
      document: { ...cipta, getElementById: (id: string) => n[id] ?? null, dispatchEvent: () => true }, CustomEvent: class {}, sessionStorage: stor({}),
      navigator: { clipboard: { writeText: salin } }, setTimeout: (f: () => void, ms: number) => (ms === 4000 ? 0 : setTimeout(f, ms)), clearTimeout, setInterval, clearInterval,
      fetch: (_: string, i: { body: string }) => {
        dihantar.push((JSON.parse(i.body) as { domain: string }).domain);
        sebelum.push(n["semak-contoh"]!.hidden);
        return Promise.resolve({ ok: true, headers: new Headers(), json: () => Promise.resolve({ masa: "2026-12-23T15:00:00Z", semakan: { wujud: true, pertanyaan: 9, gagal: [], mel: { status: "tiada" }, ...TIADA } }) });
      },
    });
    medan.value = "shop.example.com";
    n["semak-borang"]!.cetus("submit");
    await seketika();
    return { n, medan, dihantar, sebelum, hasil: n["semak-hasil"]! };
  }
  const seketika = () => new Promise((r) => setTimeout(r, 0));
  const butang = (h: Nod, kelas: string) => h.cari("button").filter((b) => b.className.includes(kelas));

  it("copies the record itself and says so, or says that it could not", async () => {
    const disalin: string[] = [];
    const { hasil } = await semak((t) => { disalin.push(t); return Promise.resolve(); });
    const b = butang(hasil, "butang-garis").filter((x) => x.textContent === "Copy the record");
    b.forEach((x) => x.tekan());
    await seketika();
    expect(disalin).toEqual(["v=spf1 -all", "v=DMARC1; p=reject"]);
    expect(b.map((x) => x.textContent)).toEqual(["Copied", "Copied"]);
    const gagal = await semak(() => Promise.reject(new Error("denied")));
    const g = butang(gagal.hasil, "butang-garis").find((x) => x.textContent === "Copy the record")!;
    g.tekan();
    await seketika();
    expect(g.textContent).toBe("Not copied. Select the text instead.");
  });

  it("Check again under every step sends the same name, whatever the field says, and moves focus to the status line", async () => {
    const { n, medan, dihantar, hasil } = await semak();
    const b = butang(hasil, "butang-pautan");
    expect(b.map((x) => x.textContent)).toEqual(["Check again", "Check again", "Check again"]);
    medan.value = "other.example";
    b[0]!.tekan();
    expect([medan.value, n["semak-status"]!.fokus]).toEqual(["shop.example.com", 1]);
    await seketika();
    expect(dihantar).toEqual(["shop.example.com", "shop.example.com"]);
  });

  it("keeps the example until a real answer is there", async () => {
    const { n, sebelum } = await semak();
    expect([sebelum[0], n["semak-contoh"]!.hidden]).toEqual([false, true]);
  });
});

describe("the example", () => {
  it.each([["en", "Example", "23 December 2026"], ["ms", "Contoh", "23 Disember 2026"]] as const)("%s: is marked, dated, plain HTML, and lists no address", (b, tanda, hari) => {
    const [, isi = ""] = MUKA[b].split('<section id="semak-contoh"');
    const contoh = isi.split("</section>")[0]!;
    expect(contoh).toContain(`<span class="lencana">${tanda}</span> <span class="hasil-nama">example.com</span>`);
    expect(contoh).toContain(hari);
    expect(contoh.match(/class="hasil-baris /g)).toHaveLength(6);
    for (const a of [...lalai.semak.contoh_jawapan.semakan.alamat.ipv4, ...lalai.semak.contoh_jawapan.semakan.alamat.ipv6]) expect(contoh).not.toContain(a);
    expect(contoh).not.toMatch(/\{|undefined|<button/);
    expect(MUKA[b].indexOf('id="semak-borang"')).toBeLessThan(MUKA[b].indexOf('id="semak-contoh"'));
  });

  it("is left out when the example name is another one than the answer's", () => {
    expect(muka({ contoh: "contoh.test" })["check/index.html"]).not.toContain('id="semak-contoh"');
  });
});
