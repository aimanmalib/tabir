// The SDK seam: exact pin, attested trust anchor only, contract errors kept by name.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KontrakRalat, TabirRalat } from "../src/klien.ts";
import { terjemahRalat } from "../src/t3n.ts";

const akar = fileURLToPath(new URL("../../", import.meta.url));
const baca = (p: string) => readFileSync(join(akar, p), "utf8");

function sumber(d: string): string[] {
  return readdirSync(join(akar, d), { withFileTypes: true }).flatMap((x) => {
    if (["node_modules", "dist", "keluaran"].includes(x.name)) return [];
    const p = join(d, x.name);
    return x.isDirectory() ? sumber(p) : /\.(ts|mts|mjs|js|json)$/.test(x.name) ? [p] : [];
  });
}

describe("Terminal 3 SDK seam", () => {
  it("pins @terminal3/t3n-sdk to an exact version that is the one installed", () => {
    const v = JSON.parse(baca("cli/package.json")).dependencies["@terminal3/t3n-sdk"] as string;
    expect(v).toMatch(/^\d+\.\d+\.\d+$/);
    const kunci = JSON.parse(baca("package-lock.json"));
    expect(kunci.packages["node_modules/@terminal3/t3n-sdk"].version).toBe(v);
  });

  it("gets the trust anchor from fetchTrustedManifest and defaults to testnet", () => {
    expect(baca("cli/src/t3n.ts")).toMatch(/fetchTrustedManifest\(this\.k\.rangkaian\)/);
    expect(JSON.parse(baca("cli/lalai.json")).rangkaian).toBe("testnet");
  });

  it("never names the unverified-server escape hatch in source", () => {
    const larangan = ["unsafe", "trust", "server"].join("_");
    const fail = ["cli", "pengawal", "papan"].flatMap((d) => {
      try { return sumber(d); } catch { return []; }
    });
    expect(fail.length).toBeGreaterThan(5);
    for (const f of fail) expect(baca(f), f).not.toContain(larangan);
  });

  it("keeps contract error codes by name and labels refusals", () => {
    const tangkap = (e: unknown) => { try { terjemahRalat(e); } catch (x) { return x; } };
    const k = tangkap(new Error("account_not_sealed")) as KontrakRalat;
    expect(k).toBeInstanceOf(KontrakRalat);
    expect(k.kod).toBe("account_not_sealed");
    const q = tangkap(new Error("query_not_allowed: cursor")) as KontrakRalat;
    expect([q.kod, q.butiran]).toEqual(["query_not_allowed", "cursor"]);
    expect((tangkap(new Error("Access denied for function")) as TabirRalat).kunci).toBe("ralat.dinafikan_t3");
    expect((tangkap(new Error("socket hang up")) as TabirRalat).kunci).toBe("ralat.t3");
  });
});
