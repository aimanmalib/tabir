// Outside operators on the dashboard (ADR-0020): no row until one is funded, their calls only when the log
// shows them, and the run page in both languages with the request route that fits the repository's state.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { janaHalaman, janaKeluaran } from "../src/jana.ts";
import { kumpul, type Sumber } from "../src/model.ts";

const CONTOH = new URL("../../contoh/papan-sumber.json", import.meta.url);
const REPO = "https://github.com/example/tabir";
const KONFIG = { papan: { hari: 14, pautan_repo: REPO }, operator: { kredit: 2000, tuntut: { kredit: 700, url: "https://claim.example.test/kit" } } };
const LUAR = `did:t3n:${"c".repeat(40)}`;

const sumber = (operator?: Sumber["operator"]): Sumber => {
  const s = JSON.parse(readFileSync(CONTOH, "utf8")) as Sumber;
  delete s.operator;
  return operator ? { ...s, operator } : s;
};
const muka = (s: Sumber, repoAwam = true) =>
  Object.fromEntries(janaHalaman(s, KONFIG, { repoAwam }).map((h) => [h.fail, h.html]));
const papan = (m: Record<string, string>) => [m["index.html"] ?? "", m["ms/index.html"] ?? ""];
const kamus = (b: string) => JSON.parse(readFileSync(new URL(`../bahasa/${b}.json`, import.meta.url), "utf8")) as Record<string, string>;

describe("operator counts", () => {
  it("are zero with no record, and the dashboard shows no operator row", () => {
    expect(kumpul(sumber(), 14).operator).toEqual({ bilangan: 0, did: [], panggilan: null });
    for (const html of papan(muka(sumber()))) expect(html).not.toContain('class="operator-luar"');
  });

  it("show one operator by short DID, and say not recorded when the log has none of their calls", () => {
    const d = kumpul(sumber({ did: [LUAR], panggilan: 0 }), 14).operator;
    expect(d).toEqual({ bilangan: 1, did: ["did:t3n:cccccc…cccc"], panggilan: null });
    const [en, ms] = papan(muka(sumber({ did: [LUAR], panggilan: 0 })));
    expect(en).toContain('class="operator-luar"');
    expect(en).toContain("1 outside operator runs Tabir");
    expect(en).toContain("not recorded in our activity log");
    expect(en).not.toContain(LUAR);
    expect(ms).toContain("1 operator luar");
  });

  it("count their calls only from the log", () => {
    expect(kumpul(sumber({ did: [LUAR], panggilan: 4 }), 14).operator.panggilan).toBe(4);
    expect(papan(muka(sumber({ did: [LUAR], panggilan: 4 })))[0]).toContain("4 of their calls");
  });

  it("go to data.json", () => {
    const data = janaKeluaran(sumber({ did: [LUAR], panggilan: 0 }), KONFIG).find((f) => f.fail === "data.json");
    expect(JSON.parse(String(data?.isi)).operator).toEqual({ bilangan: 1, did: ["did:t3n:cccccc…cccc"], panggilan: null });
  });
});

describe("run page", () => {
  it("exists in both languages, linked from each dashboard header, with the same language keys", () => {
    const m = muka(sumber());
    expect(m["run/index.html"]).toContain("<h1>Run Tabir on your Cloudflare</h1>");
    expect(m["ms/run/index.html"]).toContain("<h1>Jalankan Tabir pada Cloudflare anda</h1>");
    for (const html of papan(m)) expect(html).toMatch(/<nav class="alat">\s*<a href="run\/">/);
    expect(m["run/index.html"]).toContain('href="../ms/run/"');
    expect(m["ms/run/index.html"]).toContain('href="../../run/"');
    expect(m["run/index.html"]).toContain('href="../favicon.svg"');
    expect(Object.keys(kamus("ms")).sort()).toEqual(Object.keys(kamus("en")).sort());
  });

  it("names the configured credits and says the token stays in the operator's tenant", () => {
    const en = muka(sumber())["run/index.html"] ?? "";
    expect(en).toContain("2,000 credits");
    expect(en).toContain("tabir rahsia meterai");
    expect(en).toContain("neither do we");
  });

  it("links no code and no issue form while the repository is not public", () => {
    for (const f of ["run/index.html", "ms/run/index.html"]) {
      const html = muka(sumber(), false)[f] ?? "";
      expect(html).not.toContain("github.com");
      expect(html).toContain(f.startsWith("ms") ? "kumpulan pembangun" : "developer group");
    }
  });

  it("offers the operator issue form once the repository is public", () => {
    const en = muka(sumber(), true)["run/index.html"] ?? "";
    expect(en).toContain(`${REPO}/issues/new?template=operator.yml`);
  });

  const dengan = (tambah: object, papanK: object = {}, dijana?: string) => {
    const s = sumber();
    if (dijana) s.dijana = dijana;
    const h = janaHalaman(s, { ...KONFIG, ...tambah, papan: { ...KONFIG.papan, ...papanK } }, { repoAwam: false });
    return ["run/index.html", "ms/run/index.html"].map((f) => h.find((x) => x.fail === f)?.html ?? "");
  };

  it("sends a new operator to the free claim before anything else, in three steps", () => {
    for (const html of dengan({})) {
      const langkah = html.split('<ol class="langkah">')[1]?.split("</ol>")[0] ?? "";
      expect(langkah.match(/<li>/g)).toHaveLength(3);
      expect(langkah.split("</li>")[0]).toContain('href="https://claim.example.test/kit"');
      expect(langkah.split("</li>")[0]).toContain("700");
    }
  });

  it("turns the credits into reads at the measured cost, and leaves the line out without one", () => {
    const [en, ms] = dengan({}, { kos_baca: { kredit: 41, diukur: "2026-12-17" } });
    expect(en).toContain("about 41 credits when we measured it on 17 December 2026, so that is roughly 49 reads");
    expect(ms).toContain("17 Disember 2026");
    expect(dengan({})[0]).not.toContain("reads.");
  });

  it("gives the opening day of the source until that day is over", () => {
    const pada = (d: string) => dengan({}, { repo_dibuka: "2026-12-24" }, d);
    const [en, ms] = pada("2026-12-24T12:00:00.000Z");
    expect(en).toContain("opens on 24 December");
    expect(ms).toContain("dibuka pada 24 Disember");
    expect(pada("2026-12-25T00:00:00.000Z")[0]).toContain("not public yet");
  });

  it("offers the public check only while it is open", () => {
    const semak = { ...(JSON.parse(readFileSync(new URL("../../cli/lalai.json", import.meta.url), "utf8")) as { semak: object }).semak, aktif: true, contoh: "example.com" };
    for (const html of dengan({ semak })) expect(html).toContain('class="butang" href="../check/"');
    for (const html of dengan({ semak: { ...semak, aktif: false } })) expect(html).not.toContain('href="../check/"');
  });

  it("matches the amounts the issue form promises", () => {
    const baca = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
    const op = JSON.parse(baca("cli/lalai.json")).operator as { kredit: number; tuntut: { kredit: number; url: string } };
    const borang = baca(".github/ISSUE_TEMPLATE/operator.yml");
    for (const x of [op.kredit.toLocaleString("en-GB"), op.tuntut.kredit.toLocaleString("en-GB"), op.tuntut.url]) expect(borang).toContain(x);
  });
});
