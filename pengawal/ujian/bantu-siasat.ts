// Shared fixtures for the triage tests: one change and a fake session transcript.
import type { Perubahan } from "../src/sejarah.ts";

export function perubahan(kandungan = "192.0.2.10", nama = "app.alpha.example.test", jenis = "A"): Perubahan {
  return {
    jenis: "ditambah", medan: [], sebelum: null,
    selepas: { id: "rec-new", nama, jenis, kandungan, proxied: false, ttl: 300 },
    masa: "2026-11-16T12:17:05.000Z", larian: "2026-11-16T12:17:00.000Z", akaun: "utama",
    zon_id: "9ff8eacbbd51ba54e859b8287394bab6", zon: "alpha.example.test", mesti_kelabu: false,
  };
}

/** A stream-json transcript with one Bash call and a final answer. */
export function strim(jawapan: string, alat: { name: string; input: object }[] = []): string {
  const baris: object[] = [{ type: "system", subtype: "init" }];
  for (const a of alat) baris.push({ type: "assistant", message: { content: [{ type: "tool_use", ...a }] } });
  baris.push({ type: "result", result: jawapan, is_error: false, permission_denials: [] });
  return baris.map((b) => JSON.stringify(b)).join("\n") + "\n";
}
