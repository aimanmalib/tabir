// The SDK seam: exact pin, attested trust anchor only, contract errors kept by name.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KontrakRalat, TabirRalat } from "../src/klien.ts";
import { kodDariBadan, kreditDariBadan, terjemahRalat } from "../src/t3n.ts";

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

  it("calls the contract as an org agent through invoke(), acting for the tenant", () => {
    const t = baca("cli/src/t3n.ts");
    expect(t).toMatch(/sdk\.invoke<T>\(/);
    expect(t).toMatch(/kunci: \(\) => bacaKunciAgen\(this\.k, agen\)\.kunci, wakil: true/);
    expect(t).toMatch(/apiKey = p\.kunci\(\)/);
    expect(t).toMatch(/fetch: tangkapRalat\(apiKey, ralat\)/);
    // Only a watch's own agent may call for itself (ADR-0026); every named agent acts for the tenant.
    expect(t).toMatch(/\.\.\.\(p\.wakil \? \{ pii_did: penyewa \} : \{\}\)/);
    expect(t).not.toMatch(/wakil: false/);
    expect(t).toMatch(/contract_id: namaKanonik\(penyewa, kontrak\.nama\)/);
    // Each agent call names its own contract; the public check never goes through tabir-cf.
    expect(t).toMatch(/this\.kontrak\(this\.k\.kontrak, agen, "cf-baca", input\)/);
    expect(t).toMatch(/this\.kontrak\(s\.kontrak, s\.agen, s\.fungsi, input\)/);
  });

  it("reads the tenant balance from its own credit row and turns base units into whole credits", () => {
    const t = baca("cli/src/t3n.ts");
    expect(t).toMatch(/await klien\.getBalance\(\)/);
    expect(t).toMatch(/r\.available \/ sdk\.BASE_UNITS_PER_TOKEN/);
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

  it("reads the metering refusal (InsufficientCredit) as whole credits, without the account id", () => {
    const akaun = "ab".repeat(20);
    const badan = JSON.stringify({
      error: `InsufficientCredit (account=${akaun}, required=250000, available=1500)`, code: "forbidden",
    });
    expect(kreditDariBadan(badan)).toEqual({ perlu: 0.25, ada: 0.0015 });
    expect(JSON.stringify(kreditDariBadan(badan))).not.toContain(akaun);
    expect(kreditDariBadan(JSON.stringify({ error: "Access denied for function" }))).toBeUndefined();
    expect(kreditDariBadan("<html>403</html>")).toBeUndefined();
  });

  it("recovers the contract's named error from a refused invoke body, key cut out", () => {
    const kunci = "t3n_key_abc.def";
    const badan = (o: object) => JSON.stringify(o);
    expect(kodDariBadan(badan({ code: "bad_request", detail: "contract error: account_not_sealed: utama" }), kunci))
      .toBe("account_not_sealed: utama");
    expect(kodDariBadan(badan({ error: "account_not_sealed" }), kunci)).toBe("account_not_sealed");
    // Shape testnet returned for a read before any token was sealed (25 Nov 2026).
    expect(kodDariBadan(badan({ error: "contract error: account_not_sealed", code: "bad_request", request_id: "r" }), kunci))
      .toBe("account_not_sealed");
    expect(kodDariBadan(badan({ detail: `path_not_allowed: ${kunci}` }), kunci)).toBe("path_not_allowed: [key]");
    expect(kodDariBadan(badan({ detail: "something broke" }), kunci)).toBeUndefined();
    expect(kodDariBadan("<html>502</html>", kunci)).toBeUndefined();
    expect(kodDariBadan(badan({ detail: `upstream_error: ${"x".repeat(900)}` }), kunci)?.length).toBeLessThan(320);
  });
});
