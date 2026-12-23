// The MCP door over real HTTP: the official client against the service, with a fake Terminal 3 client behind it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { muatKamus } from "../../cli/src/bahasa.ts";
import { LALUAN_MCP } from "../src/pelayan.ts";
import { tandaUjian } from "../src/ujian.ts";
import type { SemakRespons } from "../../cli/src/klien.ts";
import { ALAT_MCP } from "../../papan/src/peta.ts";
import { ALAT } from "../src/mcp.ts";
import { JAWAPAN, MULA, Servis } from "./bantu.ts";

let s: Servis;
let klien: Client[] = [];
const buka = async (had = {}) => (s = await new Servis(had).buka());
afterEach(async () => {
  await Promise.all(klien.map((k) => k.close()));
  klien = [];
  await s.buang();
});

const EN = muatKamus("en");
const token = () => readFileSync(s.k.semak.token_fail, "utf8").trim();
const pelawat = () => (existsSync(s.k.semak.pelawat_fail) ? JSON.parse(readFileSync(s.k.semak.pelawat_fail, "utf8")) as object : {});

async function sambung(ip = "192.0.2.10", tanda?: string): Promise<Client> {
  const k = new Client({ name: "ujian", version: "1.0.0" });
  await k.connect(new StreamableHTTPClientTransport(new URL(s.url(LALUAN_MCP)), {
    requestInit: { headers: { "X-Forwarded-For": ip, ...(tanda === undefined ? {} : { "x-tabir-ujian": tanda }) } },
  }));
  klien.push(k);
  return k;
}
const semak = (k: Client, domain: unknown) => k.callTool({ name: "check_domain", arguments: { domain } as Record<string, unknown> });
const teks = (r: { content?: unknown }) => (r.content as { text: string }[])[0]!.text;

/** One raw message, the way a client of the 2025 protocol sends it without a session. */
const hantar = (isi: unknown, kepala: Record<string, string> = {}) => fetch(s.url(LALUAN_MCP), {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "X-Forwarded-For": "192.0.2.10", ...kepala },
  body: typeof isi === "string" ? isi : JSON.stringify(isi),
});

describe("MCP server", () => {
  it("offers one read-only tool, described from the language file, and makes no call for it", async () => {
    await buka();
    const { tools } = await (await sambung()).listTools();
    expect(tools).toHaveLength(1);
    expect(tools[0]).toMatchObject({
      name: "check_domain", description: EN["mcp.perihal"], annotations: { readOnlyHint: true, destructiveHint: false },
      inputSchema: { type: "object", required: ["domain"], properties: { domain: { type: "string" } } },
    });
    expect(ALAT_MCP).toBe(ALAT);
    expect(s.dipanggil).toEqual([]);
  });

  it("answers a client that sends tools/list alone, with no handshake and no session", async () => {
    await buka();
    const r = await hantar({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(r.status).toBe(200);
    expect(r.headers.get("mcp-session-id")).toBeNull();
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect((await r.text()).match(/"name":"check_domain"/g)).toHaveLength(1);
  });

  it("checks one domain with one call and answers in English what the page's address answers", async () => {
    await buka();
    const r = await semak(await sambung(), "Shop.Example.com");
    const jawapan = { checked_at: new Date(MULA).toISOString(), exists: true, dnssec: "found", dns_questions: 9, unanswered: [] };
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent).toEqual(jawapan);
    expect(JSON.parse(teks(r))).toEqual(jawapan);
    expect(s.dipanggil).toEqual([{ domain: "shop.example.com", sumber: "awam" }]);
    expect(pelawat()).toEqual({ "2026-12-22": 1 });
  });

  // The official client checks each answer against the tool's outputSchema once it has listed the tools, and throws on a mismatch.
  const PENUH: SemakRespons = {
    wujud: true, alamat: { ipv4: ["192.0.2.7"], ipv6: [] }, mel: { status: "ada", pelayan: ["mx.example.net"] },
    spf: { status: "ada", dasar: "softfail" }, dmarc: { status: "ada", dasar: "none", naik: 1 },
    caa: { status: "ada", naik: 0, terhad: true, pengeluar: ["ca.example.net"] }, dnssec: "tiada", pertanyaan: 9, gagal: ["mel", "alamat", "spf"],
  };
  it.each<[string, SemakRespons, object]>([
    ["every part", PENUH, {
      exists: true, addresses: { ipv4: ["192.0.2.7"], ipv6: [] }, mail: { status: "found", servers: ["mx.example.net"] },
      spf: { status: "found", policy: "softfail" }, dmarc: { status: "found", policy: "none", labels_up: 1 },
      caa: { status: "found", labels_up: 0, restricted: true, issuers: ["ca.example.net"] }, dnssec: "none", dns_questions: 9,
      unanswered: ["mail", "addresses", "spf"],
    }],
    ["the other states", {
      wujud: true, mel: { status: "menolak" }, spf: { status: "berganda" }, dmarc: { status: "tiada" }, caa: { status: "tidak_diketahui" },
      dnssec: "sesuatu" as "ada", pertanyaan: 7, gagal: [],
    }, {
      exists: true, mail: { status: "refuses_mail" }, spf: { status: "multiple" }, dmarc: { status: "none" }, caa: { status: "unknown" },
      dnssec: "unknown", dns_questions: 7, unanswered: [],
    }],
    ["a name that does not exist", { wujud: false, pertanyaan: 1, gagal: [] }, { exists: false, dns_questions: 1, unanswered: [] }],
  ])("matches its own outputSchema: %s", async (_, dari, jadi) => {
    await buka();
    s.jawab = async () => dari;
    const k = await sambung();
    const { tools } = await k.listTools();
    expect(tools[0]!.outputSchema).toMatchObject({ type: "object", additionalProperties: false, required: ["checked_at", "exists", "dns_questions", "unanswered"] });
    const r = await semak(k, "example.com");
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent).toEqual({ checked_at: new Date(MULA).toISOString(), ...jadi });
  });

  it.each(["localhost", "192.0.2.1", "https://example.com/", ""])("refuses %j in plain words with no call", async (d) => {
    await buka();
    const r = await semak(await sambung(), d);
    expect([r.isError, teks(r)]).toEqual([true, EN["servis.nama"]]);
    expect(s.dipanggil).toEqual([]);
  });

  it("makes no call for a missing or extra argument", async () => {
    await buka();
    const k = await sambung();
    for (const a of [{}, { domain: 7 }, { domain: "example.com", sumber: "ujian" }]) {
      const r = await k.callTool({ name: "check_domain", arguments: a }).catch(() => ({ isError: true }));
      expect(r.isError).toBe(true);
    }
    expect(s.dipanggil).toEqual([]);
  });
});

describe("limits shared with the page", () => {
  it("counts one visitor's checks together, whichever door they use", async () => {
    await buka({ sejam_pelawat: 2 });
    const k = await sambung();
    expect((await s.tanya("example.com")).status).toBe(200);
    expect((await semak(k, "example.com")).isError).toBeFalsy();
    const r = await semak(k, "example.com");
    expect([r.isError, teks(r)]).toEqual([true, expect.stringContaining("You have made 2 checks in the last hour")]);
    expect((await s.tanya("example.com")).isi.kod).toBe("had_jam");
    expect(s.dipanggil).toHaveLength(2);
    expect(pelawat()).toEqual({ "2026-12-22": 1 });
  });

  it("uses up the same day", async () => {
    await buka({ sehari: 1 });
    await semak(await sambung("192.0.2.1"), "example.com");
    expect((await s.tanya("example.com", { ip: "192.0.2.2" })).isi.kod).toBe("had_hari");
    expect(teks(await semak(await sambung("192.0.2.3"), "example.com"))).toBe(EN["servis.had_hari"]);
    expect(s.dipanggil).toHaveLength(1);
  });

  it("stops at the same off switch", async () => {
    await buka();
    writeFileSync(s.k.semak.henti_fail, "");
    expect(teks(await semak(await sambung(), "example.com"))).toBe(EN["servis.henti"]);
    expect(s.dipanggil).toEqual([]);
  });

  it("gives a batch of calls one check at a time, not one each", async () => {
    await buka();
    let selesai = () => {};
    s.jawab = () => new Promise((r) => { selesai = () => r(JAWAPAN); });
    const r = hantar([1, 2, 3].map((id) => ({
      jsonrpc: "2.0", id, method: "tools/call", params: { name: "check_domain", arguments: { domain: `a${id}.example` } },
    }))).then((x) => x.text());
    await vi.waitFor(() => expect(s.log).toHaveLength(2), 10_000);
    expect(s.log.every((b) => b.includes('"sedang"'))).toBe(true);
    selesai();
    await r;
    expect(s.dipanggil).toHaveLength(1);
  });
});

describe("the two doors are counted apart (ADR-0033)", () => {
  const saluran = () => JSON.parse(readFileSync(s.k.semak.saluran_fail, "utf8")) as object;
  const HARI = "2026-12-22";
  const kosong = { web: 0, mcp: 0 };

  it("puts one page check and one MCP check in their own columns, and says the door in the log line", async () => {
    await buka();
    expect(saluran()).toEqual({ mula: HARI, hari: {}, ujian: kosong });
    await s.tanya("a.example", { ip: "192.0.2.1" });
    expect(saluran()).toEqual({ mula: HARI, hari: { [HARI]: { web: 1, mcp: 0 } }, ujian: kosong });
    await semak(await sambung("192.0.2.2"), "a.example");
    expect(saluran()).toEqual({ mula: HARI, hari: { [HARI]: { web: 1, mcp: 1 } }, ujian: kosong });
    expect(s.log.map((b) => JSON.parse(b) as { hasil: string }).filter((b) => b.hasil === "ok")).toMatchObject([{ hasil: "ok", saluran: "web" }, { hasil: "ok", saluran: "mcp" }]);
  });

  it("keeps our own tests in columns of their own", async () => {
    await buka();
    await s.tanya("a.example", { token: token() });
    await semak(await sambung("192.0.2.2", token()), "a.example");
    expect(saluran()).toEqual({ mula: HARI, hari: {}, ujian: { web: 1, mcp: 1 } });
  });

  it("counts no failed call, and does count one that lands after its visitor was told to stop waiting", async () => {
    await buka({ masa_ms: 30 });
    s.jawab = async () => { throw new Error("x"); };
    await s.tanya("a.example", { ip: "192.0.2.1" });
    expect(saluran()).toMatchObject({ hari: {} });
    let siap = () => {};
    s.jawab = () => new Promise((r) => { siap = () => r(JAWAPAN); });
    expect((await s.tanya("a.example", { ip: "192.0.2.2" })).status).toBe(503);
    s.kini += 24 * 3_600_000; // it lands the next day, and still belongs to the day it was sent
    siap();
    await vi.waitFor(() => expect(saluran()).toMatchObject({ hari: { [HARI]: { web: 1, mcp: 0 } } }));
  });

  it("keeps the first day and the counts over a restart", async () => {
    await buka();
    await s.tanya("a.example");
    await s.tutup();
    s.kini += 24 * 3_600_000;
    await s.buka();
    await s.tanya("a.example");
    expect(saluran()).toEqual({ mula: HARI, hari: { [HARI]: { web: 1, mcp: 0 }, "2026-12-23": { web: 1, mcp: 0 } }, ujian: kosong });
  });
});

describe("what it keeps to itself", () => {
  it("counts a check with our mark as a test, and refuses a wrong mark", async () => {
    await buka();
    const tanda = tandaUjian(token(), "example.com", s.kini + s.k.semak.servis.ujian_ms);
    expect((await semak(await sambung("192.0.2.1", tanda), "example.com")).isError).toBeFalsy();
    expect(teks(await semak(await sambung("192.0.2.1", tanda), "other.example"))).toBe(EN["servis.token"]);
    expect(s.dipanggil).toEqual([{ domain: "example.com", sumber: "ujian" }]);
    expect(pelawat()).toEqual({});
  });

  it("keeps the domain and the error's own words out of the answer, the log and the console", async () => {
    await buka();
    const tulis = (["log", "info", "warn", "error", "debug"] as const).map((n) => vi.spyOn(console, n).mockImplementation(() => {}));
    s.jawab = async () => { throw new Error("secret.example.com exploded"); };
    const r = await semak(await sambung(), "secret.example.com");
    await (await hantar({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "secret.example.com" } })).text();
    await (await hantar({ secret: "secret.example.com" })).text();
    expect(teks(r)).toBe(EN["servis.gagal"]);
    expect(s.log.filter((b) => b.includes('"gagal"'))).toHaveLength(1);
    expect(s.log.join("") + JSON.stringify(tulis.flatMap((t) => t.mock.calls))).not.toContain("secret");
    tulis.forEach((t) => t.mockRestore());
  });

  it("takes POST with a JSON body of limited size, and holds no stream open", async () => {
    await buka();
    for (const method of ["GET", "DELETE", "OPTIONS"]) {
      const r = await fetch(s.url(LALUAN_MCP), { method });
      expect([method, r.status, r.headers.get("allow")]).toEqual([method, 405, "POST"]);
    }
    expect((await hantar("{")).status).toBe(400);
    expect((await hantar("7")).status).toBe(400);
    expect((await hantar({ x: "y".repeat(s.k.semak.servis.had_bait_mcp) })).status).toBe(400);
    const r = await hantar({
      jsonrpc: "2.0", id: 1, method: "subscriptions/listen",
      params: { notifications: { toolsListChanged: true }, _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "ujian", version: "1" },
        "io.modelcontextprotocol/clientCapabilities": {},
      } },
    }, { "MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "subscriptions/listen" });
    expect(await Promise.race([r.text().then(() => "ended"), new Promise((x) => setTimeout(() => x("open"), 3000))])).toBe("ended");
    expect(s.dipanggil).toEqual([]);
  });
});
