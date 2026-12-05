// The offline demo (demo/run.sh) must run from a clean checkout with no keys,
// no network and no npm install, leave no temporary folder behind, and show
// the guard catching a DNS-only name that turned proxied.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { penterjemah } from "../src/bahasa.ts";

const RUN = fileURLToPath(new URL("../../demo/run.sh", import.meta.url));
const t = penterjemah("en");
let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "tabir-demo-ujian-"));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

function jalan(tambah: Record<string, string> = {}) {
  const env: Record<string, string> = {
    HOME: tmp,
    PATH: `${join(process.execPath, "..")}:/usr/bin:/bin`,
    TMPDIR: tmp,
    TABIR_DEMO_KELUAR: join(tmp, "papan"),
    ...tambah,
  };
  return spawnSync("bash", [RUN], { env, encoding: "utf8", timeout: 60000 });
}

describe("demo/run.sh", () => {
  it("runs every step offline, raises the grey-to-orange alert and keeps only the dashboard", () => {
    const r = jalan();
    expect(r.stderr).not.toMatch(/Error|ENOENT/);
    expect(r.status).toBe(0);
    for (let n = 1; n <= 8; n++) expect(r.stdout).toContain(`== Step ${n}:`);
    expect(r.stdout).toContain("[critical]");
    expect(r.stdout).toContain("live.alpha.example.test");
    expect(r.stdout).toMatch(/2 changes/);
    expect(r.stdout).toContain(t("demo.siap", { fail: join(tmp, "papan", "index.html") }));
    expect(existsSync(join(tmp, "papan", "index.html"))).toBe(true);
    expect(existsSync(join(tmp, "papan", "ms", "index.html"))).toBe(true);
    // The temporary config and state folder is gone.
    expect(readdirSync(tmp).filter((f) => f.startsWith("tabir-demo-"))).toEqual([]);
  }, 60000);

  it("speaks Malay with TABIR_BAHASA=ms", () => {
    const r = jalan({ TABIR_BAHASA: "ms" });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(penterjemah("ms")("demo.langkah", { n: 1, tajuk: penterjemah("ms")("demo.tajuk_zon") }));
  }, 60000);

  it("refuses a Node older than 22.18 with the message from the language file", () => {
    const palsu = join(tmp, "node-lama");
    writeFileSync(palsu, "#!/bin/sh\necho 22.17.0\n");
    chmodSync(palsu, 0o755);
    const r = jalan({ TABIR_NODE: palsu });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(t("demo.perlu_node"));
    expect(r.stderr).toContain("22.17.0");
  });
});
