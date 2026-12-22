// Which names a visitor may ask about. The same rules as the contract
// (kontrak-semak/src/nama.rs), applied here first so a bad name costs nothing.
import { isIP } from "node:net";
import { domainToASCII } from "node:url";

const NAMA_MAKS = 253;
const LABEL_MAKS = 63;
const BILANGAN_LABEL_MAKS = 6;

/** Names that never exist in public DNS; looking them up would only leak a private name. */
const BUKAN_AWAM = new Set([
  "alt", "arpa", "corp", "home", "internal", "invalid", "lan", "local", "localhost", "onion", "test",
]);

const LABEL = /^(?!-)[a-z0-9-]+(?<!-)$/;
/** Anything that makes the text a URL, an address or a header rather than a name. */
const BUKAN_NAMA = /[\s/\\:@?#%[\]_,;"'<>]|\p{Cc}/u;

/** The name in lower-case ASCII form (international names as punycode), or null when it is not a public domain name. */
export function namaDomain(mentah: unknown): string | null {
  if (typeof mentah !== "string") return null;
  const teks = mentah.trim().replace(/\.$/, "");
  if (!teks || teks.length > NAMA_MAKS || BUKAN_NAMA.test(teks) || isIP(teks)) return null;
  const nama = domainToASCII(teks);
  const label = nama.split(".");
  const atas = label.at(-1) ?? "";
  const sah = nama.length <= NAMA_MAKS &&
    label.length >= 2 && label.length <= BILANGAN_LABEL_MAKS &&
    label.every((l) => l.length <= LABEL_MAKS && LABEL.test(l)) &&
    !/^\d+$/.test(atas) && !BUKAN_AWAM.has(atas);
  return sah ? nama : null;
}
