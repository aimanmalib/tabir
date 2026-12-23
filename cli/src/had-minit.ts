// Terminal 3's per-minute limit (HTTP 429): one allowance for the whole tenant,
// so the watcher and the public check can each run into the other's calls.
import { KreditRalat, type T3Klien } from "./klien.ts";

const HAD_T3 = /\b429\b|per_minute|rate.?limit/i;

/** Whether an error is that limit. An agent out of credit is not, whatever numbers its message has. */
export function kenaHadMinit(e: unknown): boolean {
  if (e instanceof KreditRalat) return false;
  const nilai = (e as { nilai?: { mesej?: unknown } } | null)?.nilai?.mesej;
  return HAD_T3.test(`${e instanceof Error ? e.message : ""} ${typeof nilai === "string" ? nilai : ""}`);
}

/**
 * Wrap the client so that a read refused by the per-minute limit is made once
 * more after `tunggu`, which should last until the minute has passed. A second
 * refusal of the same read is thrown, and so is any refusal past `maks` waits
 * through this client, so a run cannot stretch without end (ADR-0029).
 */
export function klienHadMinit(
  klien: T3Klien,
  o: { maks: number; tunggu: () => Promise<void>; dicatat: (kali: number) => void },
): T3Klien {
  let kali = 0;
  const w = Object.create(klien) as T3Klien;
  w.cfBaca = async (agen, input) => {
    try {
      return await klien.cfBaca(agen, input);
    } catch (e) {
      if (kali >= o.maks || !kenaHadMinit(e)) throw e;
      o.dicatat(++kali);
      await o.tunggu();
      return await klien.cfBaca(agen, input);
    }
  };
  return w;
}
