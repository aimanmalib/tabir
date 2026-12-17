// Offline demo (`bash demo/run.sh`). Everything runs in mock mode against the
// redacted fixtures in ujian/fikstur/olok: no Terminal 3 call, no Cloudflare
// call, no keys. Config and state live in a temporary folder that is removed
// at the end; only the dashboard page is kept (demo/keluaran, or
// TABIR_DEMO_KELUAR). Messages come from cli/bahasa (keys `demo.*`).
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { penterjemah, pilihBahasa } from "../cli/src/bahasa.ts";

const AKAR = fileURLToPath(new URL("..", import.meta.url));
const t = penterjemah(pilihBahasa(process.env));

/** Values the demo changes in the example config so it stays offline and quiet. */
const DEMO = {
  /** Zone, record name and record the "drift" step edits in the fixture copy. */
  zon_id: "9ff8eacbbd51ba54e859b8287394bab6",
  akaun: "utama",
  rekod_kelabu: "live.alpha.example.test",
  rekod_baharu: {
    id: "0123456789abcdef0123456789abcdef", name: "mail.alpha.example.test", type: "MX",
    content: "mx.example.test", proxied: false, ttl: 300,
  },
  zon_dns: "alpha.example.test",
  purge_url: "https://alpha.example.test/app.css",
};

function tulis(s: string): void {
  process.stdout.write(s + "\n");
}

function langkah(n: number, kunci: string): void {
  tulis(`\n${t("demo.langkah", { n, tajuk: t(kunci) })}`);
}

function bacaJson(f: string): Record<string, unknown> {
  return JSON.parse(readFileSync(f, "utf8")) as Record<string, unknown>;
}

export function jalan(env: NodeJS.ProcessEnv = process.env): number {
  const sementara = mkdtempSync(join(tmpdir(), "tabir-demo-"));
  try {
    return jalanDalam(sementara, env);
  } finally {
    rmSync(sementara, { recursive: true, force: true });
  }
}

function jalanDalam(sementara: string, env: NodeJS.ProcessEnv): number {
  const konfig = join(sementara, "konfig");
  const state = join(sementara, "state");
  const fikstur = join(sementara, "fikstur");
  const notifyLog = join(sementara, "notify.log");
  mkdirSync(konfig, { recursive: true });
  mkdirSync(state, { recursive: true });
  cpSync(join(AKAR, "ujian/fikstur/olok"), fikstur, { recursive: true });
  cpSync(join(AKAR, "contoh/dasar.json"), join(konfig, "dasar.json"));

  // Stand-in for the owner's alert command: it appends to a file the demo prints.
  const notify = join(sementara, "notify.sh");
  writeFileSync(notify, `#!/bin/sh\nprintf '[%s] %s\\n' "$2" "$1" >> '${notifyLog}'\n`);
  chmodSync(notify, 0o700);

  const k = bacaJson(join(AKAR, "contoh/tabir.json")) as Record<string, Record<string, unknown>>;
  k.notify = { ...k.notify, arahan: notify };
  k.siasat = { ...k.siasat, arahan: "", repo_domain: {}, rujukan: [] };
  k.pengawal = { ...k.pengawal, jeda_ms: 0 };
  k.periksa = { ...k.periksa, laluan: ["{konfig}", "{state}"] };
  writeFileSync(join(konfig, "tabir.json"), JSON.stringify(k, null, 2));
  // The watcher skips accounts with no sealed token. Mark the mock accounts as sealed:
  // names only, placeholder hashes, since the mock holds no token at all.
  const meterai = { sha256: "0".repeat(64), masa: new Date(0).toISOString() };
  const akaun = (k.akaun as unknown as string[]).map((a) => [`cf_${a}`, meterai]);
  writeFileSync(join(konfig, "cincangan.json"), JSON.stringify(Object.fromEntries(akaun), null, 2));

  const anakEnv: NodeJS.ProcessEnv = {
    HOME: sementara,
    PATH: env.PATH,
    TABIR_OLOK: "1",
    TABIR_FIKSTUR: fikstur,
    TABIR_KONFIG_DIR: konfig,
    TABIR_STATE_DIR: state,
    TABIR_BAHASA: pilihBahasa(env),
  };
  const node = (skrip: string, args: string[], label: string, jangka = 0): boolean => {
    tulis(`$ ${label}`);
    const r = spawnSync(process.execPath, [join(AKAR, skrip), ...args], { env: anakEnv, stdio: "inherit" });
    if (r.status !== jangka) {
      tulis(t("demo.gagal", { arahan: label, kod: String(r.status) }));
      return false;
    }
    return true;
  };
  const tabir = (args: string[], jangka = 0) => node("cli/bin/tabir.mjs", args, `tabir ${args.join(" ")}`, jangka);
  const pengawal = () => node("pengawal/jalan.js", [], "node pengawal/jalan.js");

  tulis(t("demo.mula"));

  langkah(1, "demo.tajuk_zon");
  if (!tabir(["cf", "zon"])) return 1;

  langkah(2, "demo.tajuk_dns");
  if (!tabir(["cf", "dns", DEMO.zon_dns])) return 1;

  langkah(3, "demo.tajuk_dinafikan");
  if (!tabir(["cf", "purge", DEMO.zon_dns, DEMO.purge_url, "--agen", "pengawal"], 1)) return 1;

  langkah(4, "demo.tajuk_asas");
  if (!pengawal()) return 1;

  langkah(5, "demo.tajuk_hanyut");
  const dns = join(fikstur, "cf", DEMO.akaun, "zones", DEMO.zon_id, "dns_records.json");
  const j = bacaJson(dns) as { result: Array<Record<string, unknown>> };
  const kelabu = j.result.find((r) => r.name === DEMO.rekod_kelabu);
  if (kelabu) kelabu.proxied = true;
  j.result.push(DEMO.rekod_baharu);
  writeFileSync(dns, JSON.stringify(j, null, 2));
  tulis(t("demo.hanyut_dibuat", { kelabu: DEMO.rekod_kelabu, baharu: DEMO.rekod_baharu.name }));
  // Pretend an hour has passed so the next run is due.
  const st = join(state, "pengawal.json");
  const jadual = bacaJson(st);
  delete jadual.dns_terakhir;
  delete jadual.tetapan_terakhir;
  writeFileSync(st, JSON.stringify(jadual));
  if (!pengawal()) return 1;
  tulis(t("demo.amaran_dihantar"));
  tulis(existsSync(notifyLog) ? readFileSync(notifyLog, "utf8").trimEnd() : t("demo.tiada_amaran"));

  langkah(6, "demo.tajuk_log");
  if (!tabir(["log", "--jam", "24"])) return 1;
  if (!tabir(["guna"])) return 1;

  langkah(7, "demo.tajuk_periksa");
  if (!tabir(["periksa-rahsia"])) return 1;

  langkah(8, "demo.tajuk_papan");
  const keluar = resolve(env.TABIR_DEMO_KELUAR || join(AKAR, "demo", "keluaran"));
  const sumber = "contoh/papan-sumber.json";
  if (!node("papan/jana.js", ["--sumber", join(AKAR, sumber), "--keluar", keluar], `node papan/jana.js --sumber ${sumber}`)) return 1;

  tulis(`\n${t("demo.siap", { fail: join(keluar, "index.html") })}`);
  return 0;
}

process.exitCode = jalan();
