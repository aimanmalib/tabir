// How our own tests prove they are ours: the token from the state folder, or a
// mark signed with it. The mark names one domain and a time a few minutes
// ahead, so a test can be sent from another network and the token stays here.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { namaDomain } from "./nama.ts";

const cap = (s: string) => createHash("sha256").update(s).digest();
const sama = (a: string, b: string) => timingSafeEqual(cap(a), cap(b));

/** `<until, ms>.<signature>` for one domain. */
export function tandaUjian(token: string, domain: string, hingga: number): string {
  return `${hingga}.${createHmac("sha256", token).update(`${hingga} ${domain}`).digest("hex")}`;
}

/** Whether a header value is the token itself, or an unexpired mark for this domain at most `had` ms ahead. */
export function ujianSah(nilai: string, token: string, domain: unknown, kini: number, had: number): boolean {
  if (sama(nilai, token)) return true;
  const hingga = Number(/^(\d{13})\.[0-9a-f]{64}$/.exec(nilai)?.[1] ?? NaN);
  const nama = namaDomain(domain);
  if (nama === null || !(hingga > kini && hingga <= kini + had)) return false;
  return sama(nilai, tandaUjian(token, nama, hingga));
}
