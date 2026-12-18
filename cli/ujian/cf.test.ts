import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lari, rumahSementara, type Rumah } from "./bantu.ts";

let r: Rumah;
beforeEach(() => { r = rumahSementara(); });
afterEach(() => r.buang());

describe("tabir cf (mock)", () => {
  it("lists zones of every configured account as JSON", async () => {
    const k = await lari(["cf", "zon", "--json"], r.env);
    expect(k.kod).toBe(0);
    const zon = JSON.parse(k.keluar) as { akaun: string; id: string; name: string }[];
    expect(zon.length).toBeGreaterThan(0);
    expect(new Set(zon.map((z) => z.akaun))).toEqual(new Set(["utama", "kedua"]));
    for (const z of zon) {
      expect(z.id).toMatch(/^[0-9a-f]{32}$/);
      expect(z.name.endsWith(".example.test")).toBe(true);
    }
  });

  it("reads only sealed accounts once any token is sealed, so an unsealed label does not fail the command", async () => {
    writeFileSync(join(r.konfig, "cincangan.json"), JSON.stringify({ cf_kedua: "0".repeat(64) }));
    const k = await lari(["cf", "zon", "--json"], r.env);
    expect(k.kod).toBe(0);
    const zon = JSON.parse(k.keluar) as { akaun: string }[];
    expect(zon.length).toBeGreaterThan(0);
    expect(new Set(zon.map((z) => z.akaun))).toEqual(new Set(["kedua"]));
  });

  it("limits to one account with --akaun", async () => {
    const k = await lari(["cf", "zon", "--akaun", "kedua", "--json"], r.env);
    const zon = JSON.parse(k.keluar) as { akaun: string }[];
    expect(zon.every((z) => z.akaun === "kedua")).toBe(true);
  });

  it("resolves a zone by name or id and prints normalised DNS rows", async () => {
    const zon = JSON.parse((await lari(["cf", "zon", "--json"], r.env)).keluar) as { id: string; name: string }[];
    const z = zon[0]!;
    const ikutNama = await lari(["cf", "dns", z.name, "--json"], r.env);
    const ikutId = await lari(["cf", "dns", z.id, "--json"], r.env);
    expect(ikutNama.kod).toBe(0);
    expect(JSON.parse(ikutId.keluar)).toEqual(JSON.parse(ikutNama.keluar));
    const jadual = await lari(["cf", "dns", z.name], r.env);
    expect(jadual.keluar.split("\n")[0]).toMatch(/^Name\s+Type\s+Content\s+Proxied\s+TTL$/);
  });

  it("prints zone settings", async () => {
    const zon = JSON.parse((await lari(["cf", "zon", "--json"], r.env)).keluar) as { name: string }[];
    const k = await lari(["cf", "tetapan", zon[0]!.name, "--json"], r.env);
    expect(k.kod).toBe(0);
    expect(JSON.parse(k.keluar).tetapan.length).toBeGreaterThan(0);
  });

  it("has no default agent for purge", async () => {
    const k = await lari(["cf", "purge", "alpha.example.test", "https://alpha.example.test/a.css"], r.env);
    expect(k.kod).toBe(2);
    expect(k.ralat).toMatch(/--agen/);
  });

  it("purges as deploy, and the grant check refuses other agents", async () => {
    const url = "https://alpha.example.test/a.css";
    expect((await lari(["cf", "purge", "alpha.example.test", url, "--agen", "deploy"], r.env)).kod).toBe(0);
    const ditolak = await lari(["cf", "purge", "alpha.example.test", url], { ...r.env, TABIR_AGEN: "pengawal" });
    expect(ditolak.kod).toBe(1);
    expect(ditolak.ralat).toMatch(/pengawal/);
  });

  it("translates named contract errors through the language file", async () => {
    const k = await lari(["cf", "zon", "--akaun", "tiada", "--json"], { ...r.env, TABIR_BAHASA: "ms" });
    expect(k.kod).toBe(1);
    expect(k.ralat).toContain("Tiada token dimeterai");
    const p = await lari(["cf", "purge", "beta.example.test", "https://beta.example.test/x", "--agen", "deploy"], r.env);
    expect(p.ralat).toBe("This zone is not in the purge policy.");
  });

  it("says purge is not turned on when an allowed zone's account has no purge token", async () => {
    const url = "https://gamma.example.test/a.css";
    const en = await lari(["cf", "purge", "gamma.example.test", url, "--agen", "deploy"], r.env);
    expect(en.kod).toBe(1);
    expect(en.ralat).toContain("not turned on for account kedua");
    expect(en.ralat).toContain("tabir rahsia meterai kedua --purge");
    const ms = await lari(["cf", "purge", "gamma.example.test", url, "--agen", "deploy"], { ...r.env, TABIR_BAHASA: "ms" });
    expect(ms.ralat).toContain("belum dihidupkan untuk akaun kedua");
    // A grant refusal still wins: the agent check happens at Terminal 3 first.
    const pengawal = await lari(["cf", "purge", "gamma.example.test", url], { ...r.env, TABIR_AGEN: "pengawal" });
    expect(pengawal.ralat).toMatch(/pengawal/);
  });

  it("rejects unknown agents, commands and options with exit code 2", async () => {
    expect((await lari(["cf", "zon", "--agen", "root"], r.env)).kod).toBe(2);
    expect((await lari(["terbang"], r.env)).kod).toBe(2);
    expect((await lari(["cf", "zon", "--tiada"], r.env)).kod).toBe(2);
    expect((await lari([], r.env)).kod).toBe(2);
    expect((await lari(["--help"], r.env)).kod).toBe(0);
  });
});
