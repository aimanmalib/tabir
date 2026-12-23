// Process entry: read the config, open the counts, listen. With TABIR_OLOK=1
// the answers come from the recorded fixtures and Terminal 3 is not called.
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { dirname } from "node:path";
import { BAHASA, penterjemah, type Bahasa, type Terjemah } from "../../cli/src/bahasa.ts";
import type { T3Klien } from "../../cli/src/klien.ts";
import { muat, type Konfig } from "../../cli/src/konfig.ts";
import { Kira } from "./kira.ts";
import { LaciPantau } from "./pantau.ts";
import { pelayan } from "./pelayan.ts";
import { julat } from "./pelawat.ts";
import { Penyemak } from "./penyemak.ts";

/** The token our own tests send, made on first start and readable by the owner only. */
export function tokenUjian(fail: string): string {
  mkdirSync(dirname(fail), { recursive: true, mode: 0o700 });
  try {
    writeFileSync(fail, randomBytes(32).toString("hex") + "\n", { mode: 0o600, flag: "wx" });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  const token = readFileSync(fail, "utf8").trim();
  if (token.length < 32) throw new Error("the test token file is too short");
  return token;
}

export function bina(
  k: Konfig, klien: Pick<T3Klien, "semakDomain">, log: (baris: string) => void, sekarang: () => number = Date.now,
): Server {
  const s = k.semak;
  const kira = new Kira(s.hari_fail, s.pelawat_fail, s.saluran_fail, sekarang);
  return pelayan({
    penyemak: new Penyemak({ k: s, kira, panggil: (i) => klien.semakDomain(i), sekarang }),
    pantau: new LaciPantau({ k: k.pantau, kira, sekarang }), had_pantau: k.pantau.had_ip_sehari,
    k: s, proksi: julat(s.servis.proksi), cloudflare: julat(s.cloudflare.julat),
    token: tokenUjian(s.token_fail),
    t: Object.fromEntries(BAHASA.map((b) => [b, penterjemah(b)])) as Record<Bahasa, Terjemah>,
    sekarang, log,
  });
}

export async function jalanServis(env: NodeJS.ProcessEnv): Promise<void> {
  const k = muat(env);
  const { T3nKlien } = await import("../../cli/src/t3n.ts");
  const { OlokKlien } = await import("../../cli/src/olok.ts");
  const s = bina(k, env.TABIR_OLOK === "1" ? new OlokKlien() : new T3nKlien(k), (b) => process.stdout.write(b + "\n"));
  s.listen(k.semak.servis.port, () => process.stdout.write(`tabir-semak :${k.semak.servis.port}\n`));
  for (const isyarat of ["SIGTERM", "SIGINT"] as const) {
    process.once(isyarat, () => {
      s.close(() => process.exit(0));
      s.closeIdleConnections();
    });
  }
}
