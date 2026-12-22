// deploy/semak.sh with stand-ins for docker, git, curl and sleep: what it mounts, what it refuses, and what it goes back to.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const DEPLOY = resolve(import.meta.dirname, "../../deploy");
const NILAI = [
  "TABIR_PAPAN_HOS", "TABIR_PAPAN_RANGKAIAN", "TABIR_PAPAN_PROKSI", "TABIR_PAPAN_PROKSI_FOLDER", "TABIR_PAPAN_NODE",
  "TABIR_SEMAK_KONFIG", "TABIR_SEMAK_STATE", "TABIR_SEMAK_BINA", "TABIR_SEMAK_IMBAS",
];

let tmp = "";
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), "tabir-semak-deploy-")); });
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const skrip = (nama: string, isi: string) => {
  const f = join(tmp, "alat", nama);
  mkdirSync(join(tmp, "alat"), { recursive: true });
  writeFileSync(f, `#!/usr/bin/env bash\n${isi}\n`);
  chmodSync(f, 0o755);
  return f;
};

interface Keadaan { pantau?: string; lama?: string; sihat?: string; imbas?: number; get?: number; mcp?: string }

function lari(o: Keadaan, ...arg: string[]) {
  const catat = join(tmp, "docker.log");
  // The stand-in remembers the image of the last `up` and calls only `sihat` healthy.
  skrip("docker", `
echo "\${TABIR_SEMAK_IMEJ:-} $*" >> "${catat}"
kini="${join(tmp, "kini")}"
case "$*" in
  compose*up*) echo "$TABIR_SEMAK_IMEJ" > "$kini" ;;
  *State.Health*) if [ "$(cat "$kini")" = "${o.sihat ?? "tabir-semak:baharu"}" ]; then echo healthy; else echo unhealthy; fi ;;
  *Config.Image*) [ -n "${o.lama ?? ""}" ] && echo "${o.lama ?? ""}" || exit 1 ;;
  cp*) cp "$2" "${join(tmp, "laluan.yaml")}" ;;
  exec*cat*) exit 1 ;;
esac`);
  skrip("git", `case "$*" in *archive*) tar -c -T /dev/null ;; *rev-parse*) echo baharu ;; esac`);
  skrip("curl", `case "$*" in *tindakan*) echo '${o.pantau ?? '{"kod":"pantau_tiada"}'}' ;; *tools/list*) echo '${o.mcp ?? '{"tools":[{"name":"check_domain"}]}'}' ;; *--data*) printf 400 ;; *) printf ${o.get ?? 405} ;; esac`);
  skrip("sleep", "exit 0");
  skrip("df", `printf 'Avail\\n 99G\\n'`);
  const konfig = join(tmp, "konfig");
  mkdirSync(konfig, { recursive: true });
  writeFileSync(join(konfig, "tabir.json"), JSON.stringify({ penyewa: { did: "did:t3n:rahsia" }, semak: { had: { sehari: 7 } }, pantau: { aktif: false, papar: true, folder: "/hos/sahaja" } }));
  const env: Record<string, string> = {
    TABIR_PAPAN_HOS: "tabir.example.test", TABIR_PAPAN_RANGKAIAN: "proxy", TABIR_PAPAN_PROKSI: "traefik",
    TABIR_PAPAN_PROKSI_FOLDER: "/dynamic", TABIR_PAPAN_NODE: process.execPath,
    TABIR_SEMAK_KONFIG: konfig, TABIR_SEMAK_STATE: join(tmp, "state"),
    TABIR_SEMAK_BINA: skrip("bina", `echo "$*" > "${join(tmp, "bina.log")}"`),
    TABIR_SEMAK_IMBAS: skrip("imbas", `exit ${o.imbas ?? 0}`),
  };
  writeFileSync(join(tmp, "hos.env"), Object.entries(env).map(([k, v]) => `${k}="${v}"`).join("\n"));
  const r = spawnSync("bash", [join(DEPLOY, "semak.sh"), ...arg], {
    encoding: "utf8",
    env: { PATH: `${join(tmp, "alat")}:${process.env.PATH ?? "/usr/bin:/bin"}`, TABIR_PAPAN_ENV: join(tmp, "hos.env"), TABIR_PAPAN_CUBAAN: "2" },
  });
  return { ...r, docker: existsSync(catat) ? readFileSync(catat, "utf8") : "" };
}

describe("deploy/semak.sh", () => {
  it.each(NILAI)("stops with exit 2 when %s is empty", (kosong) => {
    writeFileSync(join(tmp, "hos.env"), NILAI.map((v) => `${v}=${v === kosong ? "" : "x"}`).join("\n"));
    const r = spawnSync("bash", [join(DEPLOY, "semak.sh"), "--status"], {
      encoding: "utf8", env: { PATH: process.env.PATH ?? "/usr/bin:/bin", TABIR_PAPAN_ENV: join(tmp, "hos.env") },
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(kosong);
  });

  it("the example host file names every value the script needs", () => {
    const contoh = readFileSync(join(DEPLOY, "hos.env.contoh"), "utf8");
    for (const v of NILAI) expect(contoh).toMatch(new RegExp(`^${v}=\\S+`, "m"));
  });

  it("rejects an unknown option before touching anything", () => {
    const r = lari({}, "--apa");
    expect(r.status).toBe(2);
    expect(r.docker).toBe("");
  });

  it("builds, scans, runs, routes and checks", () => {
    const r = lari({});
    expect(r.status, r.stderr).toBe(0);
    expect(readFileSync(join(tmp, "bina.log"), "utf8").trim()).toBe("-f semak/Dockerfile -t tabir-semak:baharu .");
    expect(readFileSync(join(tmp, "laluan.yaml"), "utf8")).toContain("Host(`tabir.example.test`) && (Path(`/check/api`) || Path(`/check/mcp`) || Path(`/check/watch/api`))");
  });

  it("hands the container the owner's check settings and nothing else from the config", () => {
    expect(lari({}).status).toBe(0);
    expect(JSON.parse(readFileSync(join(tmp, "state", "konfig.json"), "utf8"))).toEqual({ semak: { had: { sehari: 7 } }, pantau: { aktif: false } });
  });

  it("changes nothing when the scan refuses the image", () => {
    const r = lari({ imbas: 1 });
    expect(r.status).toBe(1);
    expect(r.docker).not.toContain(" up ");
    expect(r.docker).not.toContain("cp ");
  });

  it("goes back to the image that ran before when the new one is unhealthy", () => {
    const r = lari({ lama: "tabir-semak:lama", sihat: "tabir-semak:lama" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("back on tabir-semak:lama");
    expect(r.docker).not.toContain("rm -f");
  });

  it("takes a first deploy down when it is unhealthy", () => {
    const r = lari({ sihat: "tiada" });
    expect(r.status).toBe(1);
    expect(r.docker).toContain("rm -f tabir-semak");
  });

  it("fails when the public address answers a GET", () => {
    expect(lari({ get: 200 }).status).toBe(1);
  });

  it("fails when the MCP address does not list its one tool", () => {
    const r = lari({ mcp: "<html>dashboard</html>" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("MCP tools 0 (want 1)");
    expect(lari({ mcp: "<html>dashboard</html>" }, "--status").status).toBe(1);
  });

  it("fails when the watch address is not answered by the service", () => {
    const r = lari({ pantau: "<html>404</html>" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("watch refusals 0 (want 1)");
    expect(lari({ pantau: "<html>404</html>" }, "--status").status).toBe(1);
  });

  it("mounts one agent key and the tenant record read only, and one state folder", () => {
    const compose = readFileSync(join(DEPLOY, "compose-semak.yaml"), "utf8");
    expect([...compose.matchAll(/source: (.+)/g)].map((m) => m[1])).toEqual([
      "${TABIR_SEMAK_KONFIG:?set in deploy/hos.env}/agen/awam.json",
      "${TABIR_SEMAK_KONFIG:?set in deploy/hos.env}/t3.json",
      "${TABIR_SEMAK_STATE:?set in deploy/hos.env}",
    ]);
    expect(compose.match(/read_only: true\n {8}bind/g)).toHaveLength(2);
    expect(compose).toContain("mem_limit:");
  });
});
