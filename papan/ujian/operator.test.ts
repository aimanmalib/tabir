// Outside operators on the dashboard (ADR-0020): no row until one is funded, their calls only when the log
// shows them, and the run page in both languages with the request route that fits the repository's state.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { janaHalaman, janaKeluaran } from "../src/jana.ts";
import { kumpul, type Sumber } from "../src/model.ts";

const CONTOH = new URL("../../contoh/papan-sumber.json", import.meta.url);
const REPO = "https://github.com/example/tabir";
const KONFIG = { papan: { hari: 14, pautan_repo: REPO }, operator: { kredit: 2000 } };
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
});
