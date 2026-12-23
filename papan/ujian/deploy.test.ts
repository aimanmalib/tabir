// deploy/deploy.sh refuses to run without every host value, and the tracked deploy files carry no host value.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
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

  describe("--jana with TABIR_PAPAN_MEDIA (stand-in generator)", () => {
    // A fake "node" that writes the page the real generator would, or fails when FAIL_BUILD is set.
    const sediakan = (media: string | null, gagal = false, tanpa = "-") => {
      const keluar = join(tmp, "keluar");
      const node = join(tmp, "node");
      writeFileSync(node, `#!/usr/bin/env bash
[ -n "${gagal ? "1" : ""}" ] && exit 1
while [ $# -gt 0 ]; do [ "$1" = --keluar ] && k="$2"; shift; done
for p in "" ms/ check/ ms/check/ check/watch/ ms/check/watch/; do
  [ "$p" = "${tanpa}" ] && continue
  mkdir -p "$k/$p" && echo '<p>live</p>' > "$k/$p/index.html"
done
`);
      chmodSync(node, 0o755);
      const nilai = NILAI.map((v) => `${v}=${v === "TABIR_PAPAN_KELUARAN" ? keluar : v === "TABIR_PAPAN_NODE" ? node : "x"}`);
      if (media !== null) nilai.push(`TABIR_PAPAN_MEDIA=${media}`);
      return { keluar, env: nilai.join("\n") };
    };

    it("copies the media in as reel.mp4, readable by the web server, with no temp file left", () => {
      const asal = join(tmp, "asal.mp4");
      writeFileSync(asal, "fake mp4 bytes");
      chmodSync(asal, 0o600);
      const { keluar, env } = sediakan(asal);
      const r = lari(env, "--jana");
      expect(r.status, r.stderr).toBe(0);
      expect(readFileSync(join(keluar, "reel.mp4"), "utf8")).toBe("fake mp4 bytes");
      expect(statSync(join(keluar, "reel.mp4")).mode & 0o044).toBe(0o044);
      expect(readdirSync(keluar).sort()).toEqual(["check", "index.html", "ms", "reel.mp4"]);
    });

    it("serves the two check clips beside the reel, and removes only the one that is unset", () => {
      const { keluar, env } = sediakan(join(tmp, "asal.mp4"));
      for (const n of ["asal", "tegak", "potret"]) writeFileSync(join(tmp, `${n}.mp4`), n);
      const klip = `\nTABIR_PAPAN_MEDIA_SEMAK=${join(tmp, "tegak.mp4")}`;
      expect(lari(`${env}${klip}\nTABIR_PAPAN_MEDIA_SEMAK_4X5=${join(tmp, "potret.mp4")}`, "--jana").status).toBe(0);
      const isi = (n: string) => readFileSync(join(keluar, n), "utf8");
      expect([isi("reel.mp4"), isi("check.mp4"), isi("check-4x5.mp4")]).toEqual(["asal", "tegak", "potret"]);
      expect(lari(env + klip, "--jana").status).toBe(0);
      expect(readdirSync(keluar).sort()).toEqual(["check", "check.mp4", "index.html", "ms", "reel.mp4"]);
    });

    it.each([["check.jpg", "SEMAK_KULIT"], ["pantau.jpg", "PANTAU"]])("serves the picture %s", (nama, pemboleh) => {
      const { keluar, env } = sediakan(null);
      writeFileSync(join(tmp, "gambar.jpg"), nama);
      expect(lari(`${env}\nTABIR_PAPAN_MEDIA_${pemboleh}=${join(tmp, "gambar.jpg")}`, "--jana").status).toBe(0);
      expect(readFileSync(join(keluar, nama), "utf8")).toBe(nama);
    });

    it.each(["check/", "ms/check/", "check/watch/"])("fails when the build leaves out %s, a page the public check asks for", (tanpa) => {
      const { env } = sediakan(null, false, tanpa);
      const r = lari(env, "--jana");
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(`no ${tanpa}index.html`);
    });

    it("writes no media without the variable, and removes an old copy", () => {
      const { keluar, env } = sediakan(null);
      expect(lari(env, "--jana").status).toBe(0);
      expect(existsSync(join(keluar, "reel.mp4"))).toBe(false);
      writeFileSync(join(keluar, "reel.mp4"), "old");
      expect(lari(env, "--jana").status).toBe(0);
      expect(existsSync(join(keluar, "reel.mp4"))).toBe(false);
    });

    it("copies nothing when the build fails", () => {
      const asal = join(tmp, "asal.mp4");
      writeFileSync(asal, "fake");
      const { keluar, env } = sediakan(asal, true);
      expect(lari(env, "--jana").status).not.toBe(0);
      expect(existsSync(join(keluar, "reel.mp4"))).toBe(false);
    });

    it("fails when the media file is missing", () => {
      const { env } = sediakan(join(tmp, "tiada.mp4"));
      const r = lari(env, "--jana");
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("TABIR_PAPAN_MEDIA");
    });
  });
});
