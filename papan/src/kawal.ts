// The dashboard is public. Before a page is written, every string headed for it is checked:
// nothing that looks like a hostname or an IP address, and no zone name taken from the sources.

export class PapanBocor extends Error {
  readonly medan: string;
  readonly jenis: "hos" | "ip" | "zon";
  constructor(medan: string, jenis: "hos" | "ip" | "zon") {
    // The message names the field and the kind of leak, never the value itself.
    super(`dashboard refused: ${jenis} found in ${medan}`);
    this.name = "PapanBocor";
    this.medan = medan;
    this.jenis = jenis;
  }
}

const HOS = /(?:^|[^a-z0-9.-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}(?![a-z0-9-])/i;
const IP4 = /(?:^|[^0-9.])(?:\d{1,3}\.){3}\d{1,3}(?![0-9.])/;
const IP6 = /(?:^|[^0-9a-f:])(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{0,4}(?![0-9a-f:])/i;

export function jenisBocor(teks: string, zon: string[]): "hos" | "ip" | "zon" | null {
  const kecil = teks.toLowerCase();
  if (zon.some((z) => z && kecil.includes(z.toLowerCase()))) return "zon";
  if (IP4.test(teks) || IP6.test(teks)) return "ip";
  if (HOS.test(teks)) return "hos";
  return null;
}

/** Walk every string in `nilai`; throw on the first one that could identify a zone, host or address. */
export function semakData(nilai: unknown, zon: string[], laluan = "data"): void {
  if (typeof nilai === "string") {
    const j = jenisBocor(nilai, zon);
    if (j) throw new PapanBocor(laluan, j);
  } else if (Array.isArray(nilai)) {
    nilai.forEach((v, i) => semakData(v, zon, `${laluan}[${i}]`));
  } else if (nilai && typeof nilai === "object") {
    for (const [k, v] of Object.entries(nilai)) semakData(v, zon, `${laluan}.${k}`);
  }
}

/** Last line of defence on the finished page: no zone name anywhere, whatever path it took. */
export function semakHalaman(html: string, zon: string[], nama: string): void {
  const kecil = html.toLowerCase();
  if (zon.some((z) => z && kecil.includes(z.toLowerCase()))) throw new PapanBocor(nama, "zon");
}
