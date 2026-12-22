// The mark the watcher leaves for the public check while it runs.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { denganTanda } from "../src/jalan.ts";

let akar: string;
beforeEach(() => { akar = mkdtempSync(join(tmpdir(), "tabir-tanda-")); });
afterEach(() => rmSync(akar, { recursive: true, force: true }));

it("is there during the run and gone after it, also after a run that throws", async () => {
  const fail = join(akar, "semak", "PENGAWAL");
  const ralat: string[] = [];
  expect(await denganTanda(fail, (r) => ralat.push(r), async () => existsSync(fail))).toBe(true);
  expect(existsSync(fail)).toBe(false);
  await expect(denganTanda(fail, (r) => ralat.push(r), async () => { throw new Error("run"); })).rejects.toThrow("run");
  expect(existsSync(fail)).toBe(false);
  expect(ralat).toEqual([]);
});

it("does not stop the run when it cannot be written", async () => {
  writeFileSync(join(akar, "semak"), "a file where the folder should be");
  const ralat: string[] = [];
  expect(await denganTanda(join(akar, "semak", "PENGAWAL"), (r) => ralat.push(r), async () => "ran")).toBe("ran");
  expect(ralat.length).toBeGreaterThan(0);
});
