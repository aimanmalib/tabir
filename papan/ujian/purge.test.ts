// deploy/purge.sh and the opt-in purge at the end of `deploy.sh --jana`: only changed static files, as the deploy agent, fail-open.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const DEPLOY = resolve(import.meta.dirname, "../../deploy");
const NILAI = ["TABIR_PAPAN_HOS", "TABIR_PAPAN_KELUARAN", "TABIR_PAPAN_RANGKAIAN", "TABIR_PAPAN_PROKSI", "TABIR_PAPAN_PROKSI_FOLDER", "TABIR_PAPAN_NODE"];

let tmp = "";
let sumber = "";
let keluar = "";
let log = "";
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "tabir-purge-"));
  sumber = join(tmp, "sumber");
  keluar = join(tmp, "keluar");
  log = join(tmp, "panggilan.log");
  for (const d of ["ms", "check/watch", "ms/check/watch"]) mkdirSync(join(sumber, d), { recursive: true });
  tulis({ "index.html": "<p>live</p>", "ms/index.html": "<p>langsung</p>", "check/index.html": "<p>check</p>", "ms/check/index.html": "<p>semak</p>", "check/watch/index.html": "<p>watch</p>", "ms/check/watch/index.html": "<p>pantau</p>", "data.json": "{\"n\":1}", "robots.txt": "x", "og.png": "png 1", "favicon.svg": "<svg/>" });
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const tulis = (fail: Record<string, string>) => { for (const [f, isi] of Object.entries(fail)) writeFileSync(join(sumber, f), isi); };

// Stand-in tabir: logs one line per call ("agent cf purge zone url…"); exits 1 while the file `gagal` exists.
const tabirOlok = () => {
  const f = join(tmp, "tabir");
  writeFileSync(f, `#!/usr/bin/env bash
echo "$TABIR_AGEN $*" >> "${log}"
[ -e "${join(tmp, "gagal")}" ] && { echo "cf_gagal" >&2; exit 1; }
exit 0
`);
  chmodSync(f, 0o755);
  return f;
};
const panggilan = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean) : []);

// deploy.sh --jana with a stand-in generator that copies `sumber` into the site folder.
const jana = (tambahan: string[]) => {
  const node = join(tmp, "node");
  writeFileSync(node, `#!/usr/bin/env bash
while [ $# -gt 0 ]; do [ "$1" = --keluar ] && k="$2"; shift; done
mkdir -p "$k" && cp -r "${sumber}/." "$k/"
`);
  chmodSync(node, 0o755);
  const nilai = NILAI.map((v) => `${v}=${v === "TABIR_PAPAN_KELUARAN" ? keluar : v === "TABIR_PAPAN_NODE" ? node : v === "TABIR_PAPAN_HOS" ? "papan.example.test" : "x"}`);
  const env = join(tmp, "hos.env");
  writeFileSync(env, [...nilai, `TABIR_PAPAN_TABIR=${tabirOlok()}`, ...tambahan].join("\n"));
  return spawnSync("bash", [join(DEPLOY, "deploy.sh"), "--jana"], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "/usr/bin:/bin", TABIR_PAPAN_ENV: env },
  });
};
const HIDUP = ["TABIR_PAPAN_PURGE=1", "TABIR_PAPAN_PURGE_ZON=example.test"];
const URL = (f: string) => `https://papan.example.test/${f}`;
const K = "deploy cf purge example.test";

describe("deploy.sh --jana purge", () => {
  it.each([[[]], [["TABIR_PAPAN_PURGE=0"]]])("makes no call unless the flag is 1 (%j, zone set)", (bendera: string[]) => {
    const r = jana([...bendera, "TABIR_PAPAN_PURGE_ZON=example.test"]);
    expect(r.status, r.stderr).toBe(0);
    expect(panggilan()).toEqual([]);
    expect(existsSync(join(keluar, ".purge-cap"))).toBe(false);
  });

  it("first build purges the cached file types only, as the deploy agent, then records the fingerprint", () => {
    const r = jana(HIDUP);
    expect(r.status, r.stderr).toBe(0);
    expect(panggilan()).toEqual([`${K} ${URL("favicon.svg")} ${URL("og.png")}`]);
    expect(readFileSync(join(keluar, ".purge-cap"), "utf8")).toMatch(/^[0-9a-f]{64} {2}favicon\.svg\n[0-9a-f]{64} {2}og\.png\n$/);
  });

  it("an hourly build that only changes data.json and HTML makes no call", () => {
    expect(jana(HIDUP).status).toBe(0);
    tulis({ "data.json": "{\"n\":2}", "index.html": "<p>new</p>", "robots.txt": "y" });
    const r = jana(HIDUP);
    expect(r.status, r.stderr).toBe(0);
    expect(panggilan()).toHaveLength(1);
    expect(r.stdout).toContain("no static file changed");
  });

  it("a changed static file is purged alone", () => {
    expect(jana(HIDUP).status).toBe(0);
    tulis({ "og.png": "png 2" });
    expect(jana(HIDUP).status).toBe(0);
    expect(panggilan()[1]).toBe(`${K} ${URL("og.png")}`);
  });

  it("a failed purge keeps the build green, warns, keeps the old fingerprint, and the next build tries again", () => {
    expect(jana(HIDUP).status).toBe(0);
    const cap = readFileSync(join(keluar, ".purge-cap"), "utf8");
    tulis({ "og.png": "png 2" });
    writeFileSync(join(tmp, "gagal"), "");
    const r = jana(HIDUP);
    expect(r.status).toBe(0);
    expect(r.stderr).toContain("purge of 1 URL(s) failed");
    expect(readFileSync(join(keluar, ".purge-cap"), "utf8")).toBe(cap);
    expect(readFileSync(join(keluar, "index.html"), "utf8")).toBe("<p>live</p>");
    rmSync(join(tmp, "gagal"));
    expect(jana(HIDUP).status).toBe(0);
    expect(panggilan().slice(1)).toEqual([`${K} ${URL("og.png")}`, `${K} ${URL("og.png")}`]);
    expect(readFileSync(join(keluar, ".purge-cap"), "utf8")).not.toBe(cap);
  });

  it("the flag without a zone warns and makes no call", () => {
    const r = jana(["TABIR_PAPAN_PURGE=1"]);
    expect(r.status).toBe(0);
    expect(r.stderr).toContain("TABIR_PAPAN_PURGE_ZON");
    expect(panggilan()).toEqual([]);
  });

  it("the example host file documents the flag and the zone", () => {
    const contoh = readFileSync(join(DEPLOY, "hos.env.contoh"), "utf8");
    expect(contoh).toMatch(/^# TABIR_PAPAN_PURGE=1$/m);
    expect(contoh).toMatch(/^# TABIR_PAPAN_PURGE_ZON=/m);
  });
});

describe("deploy/purge.sh", () => {
  const lari = (...arg: string[]) => spawnSync("bash", [join(DEPLOY, "purge.sh"), ...arg], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "/usr/bin:/bin" },
  });

  it("sends at most 30 URLs per call", () => {
    for (let i = 0; i < 31; i++) writeFileSync(join(sumber, `g${String(i).padStart(2, "0")}.png`), `p${i}`);
    rmSync(join(sumber, "og.png")); rmSync(join(sumber, "favicon.svg"));
    const r = lari(sumber, "https://papan.example.test/", "example.test", "--", tabirOlok());
    expect(r.status, r.stderr).toBe(0);
    const p = panggilan();
    expect(p.map((x) => x.split(" ").length - 4)).toEqual([30, 1]);
    expect(p[1]).toBe(`${K} ${URL("g30.png")}`);
  });

  it("purges a file that was removed, since the cache can still hold it", () => {
    expect(lari(sumber, "https://papan.example.test", "example.test", "--", tabirOlok()).status).toBe(0);
    rmSync(join(sumber, "og.png"));
    expect(lari(sumber, "https://papan.example.test", "example.test", "--", tabirOlok()).status).toBe(0);
    expect(panggilan()[1]).toBe(`${K} ${URL("og.png")}`);
  });

  it("stops with exit 2 on wrong arguments, before any call", () => {
    expect(lari(sumber, "https://papan.example.test").status).toBe(2);
    expect(lari(sumber, "http://papan.example.test", "example.test", "--", tabirOlok()).status).toBe(2);
    expect(lari(join(tmp, "tiada"), "https://papan.example.test", "example.test", "--", tabirOlok()).status).toBe(2);
    expect(panggilan()).toEqual([]);
  });
});
