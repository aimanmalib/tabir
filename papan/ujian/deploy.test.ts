// deploy/deploy.sh refuses to run without every host value, and the tracked deploy files carry no host value.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const DEPLOY = resolve(import.meta.dirname, "../../deploy");
const NILAI = ["TABIR_PAPAN_HOS", "TABIR_PAPAN_KELUARAN", "TABIR_PAPAN_RANGKAIAN", "TABIR_PAPAN_PROKSI", "TABIR_PAPAN_PROKSI_FOLDER", "TABIR_PAPAN_NODE"];

let tmp = "";
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), "tabir-deploy-")); });
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const lari = (env: string | null, ...arg: string[]) => {
  const f = join(tmp, "hos.env");
  if (env !== null) writeFileSync(f, env);
  return spawnSync("bash", [join(DEPLOY, "deploy.sh"), ...arg], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "/usr/bin:/bin", TABIR_PAPAN_ENV: f },
  });
};

describe("deploy/deploy.sh", () => {
  it("stops with exit 2 when the host file is missing", () => {
    const r = lari(null, "--status");
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("hos.env");
  });

  it.each(NILAI)("stops with exit 2 when %s is empty", (kosong) => {
    const env = NILAI.map((v) => `${v}=${v === kosong ? "" : "x"}`).join("\n");
    const r = lari(env, "--status");
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(kosong);
  });

  it("rejects an unknown option before touching anything", () => {
    const r = lari(NILAI.map((v) => `${v}=x`).join("\n"), "--apa");
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage");
  });

  it("the example host file names every value the script needs", () => {
    const contoh = readFileSync(join(DEPLOY, "hos.env.contoh"), "utf8");
    for (const v of NILAI) expect(contoh).toMatch(new RegExp(`^${v}=\\S+`, "m"));
  });

  it("tracked route and compose files take the address and network from the host file", () => {
    const route = readFileSync(join(DEPLOY, "traefik.yaml.templat"), "utf8");
    expect(route.match(/Host\(`([^`]*)`\)/g)).toEqual(["Host(`@HOS@`)", "Host(`@HOS@`)"]);
    const compose = readFileSync(join(DEPLOY, "compose.yaml"), "utf8");
    expect(compose).toContain("${TABIR_PAPAN_KELUARAN:?");
    expect(compose).toContain("name: ${TABIR_PAPAN_RANGKAIAN:?");
    expect(compose).toMatch(/image: nginx:\d+\.\d+\.\d+-alpine$/m);
  });

  it("every response tells a proxy in front not to rewrite it, and the script policy stays self-only", () => {
    const conf = readFileSync(join(DEPLOY, "nginx", "papan.conf"), "utf8");
    const cache = conf.match(/add_header Cache-Control "[^"]*"/g) ?? [];
    expect(cache.length).toBeGreaterThan(1);
    for (const c of cache) expect(c).toContain("no-transform");
    expect(conf.match(/^\s*location\b/gm)?.length).toBe(cache.length + 1);
    const kepala = readFileSync(join(DEPLOY, "nginx", "kepala.inc"), "utf8");
    expect(kepala).toContain("script-src 'self' 'unsafe-inline';");
  });
});
