// Test helpers: a temp config/state home and an in-process CLI runner.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { jalan, type Io } from "../src/main.ts";

export interface Rumah {
  akar: string;
  konfig: string;
  state: string;
  env: NodeJS.ProcessEnv;
  buang: () => void;
}

export function rumahSementara(konfig: object = { akaun: ["utama", "kedua"] }): Rumah {
  const akar = mkdtempSync(join(tmpdir(), "tabir-ujian-"));
  const k = join(akar, "konfig");
  const s = join(akar, "state");
  mkdirSync(k, { recursive: true });
  mkdirSync(s, { recursive: true });
  writeFileSync(join(k, "tabir.json"), JSON.stringify(konfig));
  return {
    akar, konfig: k, state: s,
    env: { HOME: akar, TABIR_KONFIG_DIR: k, TABIR_STATE_DIR: s, TABIR_OLOK: "1" },
    buang: () => rmSync(akar, { recursive: true, force: true }),
  };
}

export interface Keputusan {
  kod: number;
  keluar: string;
  ralat: string;
}

export async function lari(argv: string[], env: NodeJS.ProcessEnv, io: Partial<Io> = {}): Promise<Keputusan> {
  const keluar: string[] = [];
  const ralat: string[] = [];
  const kod = await jalan(argv, env, {
    tulis: (t) => keluar.push(t),
    tulisRalat: (t) => ralat.push(t),
    sekarang: () => Date.UTC(2026, 10, 16, 12, 0, 0),
    ...io,
  });
  return { kod, keluar: keluar.join("\n"), ralat: ralat.join("\n") };
}

/** A token-shaped value made at test time, so no token-like literal sits in the repo. */
export function tokenPalsu(): string {
  const abjad = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  return [...randomBytes(40)].map((b) => abjad[b % abjad.length]).join("");
}
