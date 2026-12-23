// The door for agents: a public MCP server (Streamable HTTP, no session) with
// one tool, `check_domain`. It adds a protocol and nothing else. The check, its
// limits and its counts are those of /check/api, through `semakSatu`.
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import type { Terjemah } from "../../cli/src/bahasa.ts";
import { jawapanInggeris, skemaJawapan } from "./jawapan-mcp.ts";
import { KEPALA_JAWAPAN, semakSatu, type Pemanggil, type PilihanPelayan } from "./pelayan.ts";

export const ALAT = "check_domain";
const diam = () => {};
/** The SDK logs to the console unless told otherwise, and what it logs may quote the request. */
const TANPA_LOG = { debug: diam, info: diam, warn: diam, error: diam };

/** `domain` may be any text here: `namaDomain` is the one judge of names, so both doors refuse the same ones. */
const skema = (t: Terjemah) => fromJsonSchema<{ domain: string }>({
  type: "object",
  properties: { domain: { type: "string", description: t("mcp.domain") } },
  required: ["domain"],
  additionalProperties: false,
});

function binaMcp(o: PilihanPelayan, p: Pemanggil): McpServer {
  const t = o.t.en;
  const s = new McpServer({ name: o.k.kontrak.nama, version: o.k.kontrak.versi }, { capabilities: { tools: { listChanged: false } } });
  s.registerTool(ALAT, {
    title: t("mcp.tajuk"), description: t("mcp.perihal"), inputSchema: skema(t),
    outputSchema: fromJsonSchema<Record<string, unknown>>(skemaJawapan(t)),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async ({ domain }) => {
    const h = await semakSatu(o, domain, p, "en");
    if (!h.ok) return { isError: true, content: [{ type: "text", text: h.mesej }] };
    const jawapan = jawapanInggeris(h.jawapan);
    return { content: [{ type: "text", text: JSON.stringify(jawapan) }], structuredContent: jawapan };
  });
  return s;
}

/** Answer one MCP request whose body has been read. A new server is made for it and nothing is kept after it. */
export async function layanMcp(
  o: PilihanPelayan, req: IncomingMessage, res: ServerResponse, isi: unknown, p: Pemanggil,
): Promise<void> {
  const kepala = new Headers();
  for (const [n, v] of Object.entries(req.headers)) if (v !== undefined) kepala.set(n, Array.isArray(v) ? v.join(", ") : v);
  const mcp = createMcpHandler(() => binaMcp(o, p), { responseMode: "json", logger: TANPA_LOG, onerror: diam });
  try {
    // The address in the request is never used; only the path of the real one is ours to know.
    const r = await mcp.fetch(new Request("http://localhost/", { method: "POST", headers: kepala, signal: p.isyarat }), { parsedBody: isi });
    if (res.destroyed) return;
    res.setHeaders(r.headers);
    // Set, not merged: the SDK sends a Cache-Control of its own under another spelling.
    for (const [n, v] of Object.entries(KEPALA_JAWAPAN)) res.setHeader(n, v);
    res.writeHead(r.status);
    if (r.body) await pipeline(Readable.fromWeb(r.body as ReadableStream), res).catch(diam);
    else res.end();
  } finally {
    await mcp.close();
  }
}
