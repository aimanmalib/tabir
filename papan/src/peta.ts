// Files for programs that read the site: sitemap.xml for search engines and llms.txt for language models, which need
// the public address from the config, and the proof the MCP Registry reads before it lists a server under this address. The watch page is in neither: it means nothing without its private link.
import type { Terjemah } from "../../cli/src/bahasa.ts";
import { esc } from "./carta.ts";
import { semakDibuka, type KonfigSemakHalaman } from "./halaman-semak.ts";

const TERSOROK = '<meta name="robots" content="noindex">';

/** Every page a search engine may list, each with its version in the other language. */
export function binaPeta(halaman: { fail: string; html: string }[], url: string): string {
  const laluan = halaman.filter((h) => !h.html.includes(TERSOROK)).map((h) => h.fail.replace(/index\.html$/, ""));
  const baris = laluan.map((l) => {
    const en = l.replace(/^ms\//, "");
    const pasangan = [["en", en], ["ms", `ms/${en}`]] as const;
    return `<url><loc>${esc(url + l)}</loc>${pasangan.map(([b, x]) => `<xhtml:link rel="alternate" hreflang="${b}" href="${esc(url + x)}"/>`).join("")}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${baris.join("\n")}
</urlset>
`;
}

/** Where the MCP Registry looks for the proof (its "HTTP authentication"). */
export const BUKTI_MCP_FAIL = ".well-known/mcp-registry-auth";

/** The proof line for a public Ed25519 key: 32 bytes in base64. Anything else is refused before a page is written. */
export function binaBuktiMcp(kunci: string): string {
  if (!/^[A-Za-z0-9+/]{43}=$/.test(kunci)) throw new Error("papan.mcp_registry_kunci: a public Ed25519 key, 32 bytes in base64");
  return `v=MCPv1; k=ed25519; p=${kunci}\n`;
}

/** Name of the tool at /check/mcp (`ALAT` in semak/src/mcp.ts; a test keeps the two equal). */
export const ALAT_MCP = "check_domain";

/** What the site is and where its parts are, in Markdown (llmstxt.org). The check is listed only while it is open. */
export function binaLlms(t: Terjemah, url: string, semak?: KonfigSemakHalaman): string {
  const butir = (nama: string, ke: string, ayat: string) => `- [${nama}](${url}${ke}): ${ayat}`;
  const buka = semakDibuka(semak);
  return [
    "# Tabir", "", `> ${t("llms.ringkas")}`, "",
    `## ${t("llms.halaman")}`, "",
    ...(buka ? [butir(t("semak.wira_pautan"), "check/", t("llms.semak"))] : []),
    butir(t("laman.tajuk"), "", t("llms.papan")),
    butir(t("jalankan.laman_tajuk"), "run/", t("llms.jalankan")), "",
    ...(buka && semak.mcp_papar === true
      ? [`## ${t("llms.ejen")}`, "", butir("MCP", "check/mcp", t("llms.mcp", { alat: ALAT_MCP, sejam: semak.had.sejam_pelawat })), ""] : []),
    `## ${t("llms.data")}`, "", butir("data.json", "data.json", t("llms.json")), "",
  ].join("\n");
}
