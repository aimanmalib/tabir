// The answer of `check_domain` in English, with its schema. The contract answers with Malay keys and the check page
// reads those; an agent that finds the tool in a registry gets keys it can read without a glossary (ADR-0031).
import type { SemakRespons, StatusSemak } from "../../cli/src/klien.ts";
import type { Terjemah } from "../../cli/src/bahasa.ts";
import type { Jawapan } from "./penyemak.ts";

const STATUS: Record<StatusSemak, string> = {
  ada: "found", tiada: "none", berganda: "multiple", menolak: "refuses_mail", tidak_diketahui: "unknown",
};
/** Parts whose question went unanswered; a part the contract may add later keeps its own name. */
const BAHAGIAN: Record<string, string> = { alamat: "addresses", mel: "mail" };

const status = (s: StatusSemak) => STATUS[s] ?? "unknown";
/** Leave out what the contract did not say: absent is not the same as empty. */
const ada = (k: string, v: unknown) => (v === undefined ? {} : { [k]: v });

function semakan(s: SemakRespons): Record<string, unknown> {
  return {
    exists: s.wujud,
    ...ada("addresses", s.alamat && { ipv4: s.alamat.ipv4, ipv6: s.alamat.ipv6 }),
    ...ada("mail", s.mel && { status: status(s.mel.status), ...ada("servers", s.mel.pelayan) }),
    ...ada("spf", s.spf && { status: status(s.spf.status), ...ada("policy", s.spf.dasar) }),
    ...ada("dmarc", s.dmarc && { status: status(s.dmarc.status), ...ada("policy", s.dmarc.dasar), ...ada("labels_up", s.dmarc.naik) }),
    ...ada("caa", s.caa && {
      status: status(s.caa.status), ...ada("labels_up", s.caa.naik), ...ada("restricted", s.caa.terhad), ...ada("issuers", s.caa.pengeluar),
    }),
    ...ada("dnssec", s.dnssec && status(s.dnssec)),
    dns_questions: s.pertanyaan,
    unanswered: s.gagal.map((b) => BAHAGIAN[b] ?? b),
  };
}

export const jawapanInggeris = (j: Jawapan): Record<string, unknown> => ({ checked_at: j.masa, ...semakan(j.semakan) });

/** JSON Schema of the answer above. Only what every answer carries is required: a name that does not exist has no parts. */
export function skemaJawapan(t: Terjemah) {
  const teks = (k: string) => ({ type: "string", description: t(`mcp.jawapan.${k}`) });
  const senarai = (k: string) => ({ type: "array", items: { type: "string" }, description: t(`mcp.jawapan.${k}`) });
  const keadaan = { type: "string", enum: Object.values(STATUS), description: t("mcp.jawapan.status") };
  const objek = (properties: Record<string, unknown>, required: string[]) => ({ type: "object", properties, required, additionalProperties: false });
  const naik = { type: "integer", minimum: 0, description: t("mcp.jawapan.labels_up") };
  return objek({
    checked_at: teks("checked_at"),
    exists: { type: "boolean", description: t("mcp.jawapan.exists") },
    addresses: { ...objek({ ipv4: senarai("ipv4"), ipv6: senarai("ipv6") }, ["ipv4", "ipv6"]), description: t("mcp.jawapan.addresses") },
    mail: objek({ status: keadaan, servers: senarai("servers") }, ["status"]),
    spf: objek({ status: keadaan, policy: teks("spf_policy") }, ["status"]),
    dmarc: objek({ status: keadaan, policy: teks("dmarc_policy"), labels_up: naik }, ["status"]),
    caa: objek({ status: keadaan, labels_up: naik, restricted: { type: "boolean", description: t("mcp.jawapan.restricted") }, issuers: senarai("issuers") }, ["status"]),
    dnssec: keadaan,
    dns_questions: { type: "integer", minimum: 0, description: t("mcp.jawapan.dns_questions") },
    unanswered: senarai("unanswered"),
  }, ["checked_at", "exists", "dns_questions", "unanswered"]) as { type: "object"; [k: string]: unknown };
}
