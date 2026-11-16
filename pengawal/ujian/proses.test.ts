// The cron entry under a bare environment (no nvm PATH), against the mock.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const AKAR = fileURLToPath(new URL("../../", import.meta.url));

describe("pengawal/jalan.js", () => {
  it("runs from a bare cron-like environment and writes a baseline", () => {
    const akar = mkdtempSync(join(tmpdir(), "tabir-proses-"));
    try {
      const konfig = join(akar, "konfig");
      const state = join(akar, "state");
      mkdirSync(konfig);
      copyFileSync(join(AKAR, "contoh", "tabir.json"), join(konfig, "tabir.json"));
      copyFileSync(join(AKAR, "contoh", "dasar.json"), join(konfig, "dasar.json"));
      const env = {
        HOME: akar, PATH: "/usr/bin:/bin", TABIR_OLOK: "1", TABIR_KONFIG_DIR: konfig, TABIR_STATE_DIR: state,
        TABIR_KONFIG: "", TABIR_BAHASA: "en",
      };
      // The example config points the notifier at a path that does not exist here;
      // a baseline run sends no alert, so it is never called.
      const keluar = execFileSync(process.execPath, [join(AKAR, "pengawal", "jalan.js")], { env, encoding: "utf8" });
      expect(keluar).toContain("3");
      const larian = readFileSync(join(state, "larian.jsonl"), "utf8").trim().split("\n");
      expect(JSON.parse(larian[0] ?? "{}")).toMatchObject({ status: "asas", zon: 3 });
    } finally {
      rmSync(akar, { recursive: true, force: true });
    }
  });
});
