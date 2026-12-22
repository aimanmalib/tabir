// Who is asking, as far as the limits need to know. The address is used in
// memory to make a hash and is never written or logged.
import { BlockList, isIP, isIPv6 } from "node:net";
import type { IncomingHttpHeaders } from "node:http";

/** Does this address fall in one of the ranges? */
export type Julat = (ip: string) => boolean;

/** `::ffff:192.0.2.1` is the IPv4 address written the long way. */
const ringkas = (ip: string) => ip.trim().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "");

export function julat(senarai: string[]): Julat {
  const b = new BlockList();
  for (const s of senarai) {
    const [alamat = "", awalan = ""] = s.split("/");
    if (!isIP(alamat) || !/^\d+$/.test(awalan)) throw new Error(`not an address range: ${s}`);
    b.addSubnet(alamat, Number(awalan), isIPv6(alamat) ? "ipv6" : "ipv4");
  }
  return (ip) => {
    const v = isIP(ip);
    return v !== 0 && b.check(ip, v === 6 ? "ipv6" : "ipv4");
  };
}

/** The last value of a header that may repeat: the one the nearest server added. */
function akhir(h: string | string[] | undefined): string {
  const teks = Array.isArray(h) ? h.join(",") : (h ?? "");
  return ringkas(teks.split(",").at(-1) ?? "");
}

/**
 * The visitor's address. Headers are believed one hop at a time: the forwarded
 * address only from our own proxy, and Cloudflare's visitor header only when
 * the hop before the proxy is a Cloudflare address. Anyone else can write
 * either header, so theirs is ignored.
 */
export function alamatPelawat(
  soket: string | undefined, h: IncomingHttpHeaders, dari: { proksi: Julat; cloudflare: Julat },
): string {
  const rakan = ringkas(soket ?? "");
  if (!dari.proksi(rakan)) return rakan;
  const hop = akhir(h["x-forwarded-for"]);
  if (!isIP(hop)) return rakan;
  if (!dari.cloudflare(hop)) return hop;
  const pelawat = akhir(h["cf-connecting-ip"]);
  return isIP(pelawat) ? pelawat : hop;
}

/** One IPv6 household holds a whole /64, so the limits count the /64 and not the address. */
export function kunciAlamat(ip: string): string {
  if (!isIPv6(ip)) return ip;
  const [kepala = "", ekor = ""] = ip.toLowerCase().split("%")[0]!.split("::");
  const a = kepala ? kepala.split(":") : [];
  const b = ekor ? ekor.split(":") : [];
  const penuh = ip.includes("::") ? [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a;
  return penuh.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
