// The walkthrough's poster: a JPEG on this host, published beside the pages so the page asks no other site for it.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** Name it is published under. */
export const POSTER_FAIL = "video.jpg";

export interface Poster {
  /** Address relative to the folder root; the tag changes with the picture, so no cache shows an old one. */
  fail: string;
  lebar: number;
  tinggi: number;
  isi: Buffer;
}

/** Width and height from a JPEG's frame header; throws on anything that is not a JPEG. */
export function saizJpeg(isi: Buffer): { lebar: number; tinggi: number } {
  if (isi.length > 4 && isi.readUInt16BE(0) === 0xffd8) {
    for (let i = 2; i + 9 <= isi.length && isi[i] === 0xff; i += 2 + isi.readUInt16BE(i + 2)) {
      const m = isi[i + 1]!;
      // Start-of-frame markers; C4, C8 and CC share the range but are tables, not frames.
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { tinggi: isi.readUInt16BE(i + 5), lebar: isi.readUInt16BE(i + 7) };
    }
  }
  throw new Error("papan.video.poster: not a JPEG");
}

export function bacaPoster(laluan: string): Poster {
  const isi = readFileSync(laluan);
  const tanda = createHash("sha256").update(isi).digest("hex").slice(0, 8);
  return { fail: `${POSTER_FAIL}?v=${tanda}`, ...saizJpeg(isi), isi };
}
