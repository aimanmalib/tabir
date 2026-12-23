// Configuration: defaults in cli/lalai.json, owner values in ~/.config/tabir/tabir.json.
// Code reads values; it does not hold them.
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface Konfig {
  rangkaian: "testnet" | "sandbox" | "production";
  /** Language for messages sent by unattended jobs (the watcher); TABIR_BAHASA wins. */
  bahasa: string;
  penyewa: { did: string; kunci_fail: string };
  kontrak: { nama: string; versi: string };
  /** Terminal 3 setup for `tabir init --t3`: record file, org name, agent name prefix, WASM path (empty = repo build), maps, hosts, grants. */
  t3: {
    rekod_fail: string; org_nama: string; agen_awalan: string; wasm: string;
    peta: string[]; hos: string[]; geran: Record<string, string[]>; fungsi_purge: string;
  };
  akaun: string[];
  agen: { lalai: string; folder: string; nama: string[] };
  state: string;
  cf: { per_halaman: number; had_halaman: number };
  /** Activity log: default window in hours, most pages read per command (each page is one request). */
  log: { jam: number; had_halaman: number };
  guna: { hari: number };
  /** Agent top-up (ambang/isi) and the watcher's tenant-balance guard in whole credits (0 = off). */
  dana: { ambang: number; isi: number; amaran_peratus: number; amaran_baki: number; henti_baki: number };
  /** Outside operators (ADR-0020): credits sent once to each, the most one may get, how many there may be, the ledger note. */
  operator: {
    kredit: number; had_kredit: number; had_bilangan: number; nota: string;
    /** Free credits a new tenant claims from Terminal 3 itself, and where (shown on the run page). */
    tuntut: { kredit: number; url: string };
  };
  /** Public domain check (ADR-0023): its own contract, agent and one DNS host. */
  semak: KonfigSemak;
  /** Domains watched for other people (ADR-0026), each by an agent of its own. */
  pantau: KonfigPantau;
  rahsia: { cincangan_fail: string; awalan_baca: string; awalan_purge: string };
  periksa: { laluan: string[]; abai: string[]; had_bait: number; corak: string[] };
  jadual: { dns_minit: number; tetapan_jam: number; toleransi_minit: number };
  pengawal: { agen: string; jeda_ms: number; dasar_fail: string; gagal_berturut: number; akaun_dari_meterai: boolean; isi_sendiri: boolean; isi_tunggu_ms: number; isi_maks: number; had_tunggu_ms: number; had_maks: number };
  notify: { arahan: string; had_ms: number };
  /**
   * Public dashboard: window in days, output folder (empty = papan/keluaran), repository link, most log rows read,
   * the address it is served at (empty = no share card; needed for an absolute og:image), and the measured cost of one read.
   */
  papan: {
    hari: number; keluaran: string; pautan_repo: string; had_log: number; url_awam: string;
    /** Public Ed25519 key (base64) of the MCP Registry login for this address; "" = no proof file is served. */
    mcp_registry_kunci: string;
    /** Day the repository is planned to open (YYYY-MM-DD), shown until it has; "" = no date on the page. */
    repo_dibuka: string;
    kos_baca: { kredit: number | null; diukur: string };
    /** Walkthrough video (url empty = no video section), its length as the page shows it, and a JPEG of it on this host to publish as its poster ("" = a plain button). */
    video: { url: string; tempoh: string; poster: string };
    /** Records shown in the dashboard's tool frame (one zone of the watcher's newest run). */
    alat_baris: number;
    /** Zones by owner (P8a): `{ sumber, zon: { <zone id>: "sendiri" | "klien" } }`; absent = no line. Checked by papan. */
    pemilikan?: unknown;
  };
  siasat: KonfigSiasat;
}

export interface KonfigSemak {
  /** Show the check form on the dashboard. */
  aktif: boolean;
  /** Day it opened to the public (YYYY-MM-DD, UTC), said on the page until there is a visitor to count; "" = no date. */
  dibuka: string;
  kontrak: { nama: string; versi: string };
  /** WASM path (empty = repo build). */
  wasm: string;
  fungsi: string;
  agen: string;
  /** Where setup writes the agent's DID (public, not a secret). */
  did_fail: string;
  /** Visitors per UTC day, written by the public service: `{ "YYYY-MM-DD": n }`, counts only. */
  pelawat_fail: string;
  /** The service's own count for today: checks, and salted visitor hashes that go with the day. */
  hari_fail: string;
  /** Checks per UTC day by the door they came through, page or MCP, written by the public service: counts only. */
  saluran_fail: string;
  /** Off switch: while this file exists no check is made. */
  henti_fail: string;
  /** Token our own tests send, so they are counted as `ujian`. */
  token_fail: string;
  hos: string[];
  /** Credits sent to the agent once, when it is set up. */
  dana: number;
  /** Measured cost of one check. */
  kos: { kredit: number | null; diukur: string };
  /** Limits of the public service: checks at once, pause between them, per visitor an hour, all visitors a day, longest wait. */
  had: { serentak: number; jeda_ms: number; sejam_pelawat: number; sehari: number; masa_ms: number };
  /** What the check page does when told to wait: how many times it asks again by itself, and the longest wait in seconds it counts down; a longer one is only said. */
  ulang: { kali: number; maks_s: number };
  /**
   * Giving way to the watcher, which shares the tenant's per-minute limit: the file it leaves while it runs, the age at
   * which that file is taken for a dead run, and the minutes of the hour (UTC, inclusive) just before a run that count as
   * part of it. In that time checks start `jeda_ms` apart; 0 = none is made, and a visitor is told to wait `cuba_ms`.
   */
  laluan: { fail: string; maks_ms: number; jeda_ms: number; cuba_ms: number; minit: [number, number][] };
  /** The HTTP service: port, largest body (a form post, and an MCP message, which carries more around the name), longest time to send a request, how long a signed test mark lasts, and the addresses our own proxy may have. */
  servis: { port: number; had_bait: number; had_bait_mcp: number; baca_ms: number; ujian_ms: number; proksi: string[] };
  /** Cloudflare's published address ranges and the day they were copied. */
  cloudflare: { sumber: string; diambil: string; julat: string[] };
  /** Newest log rows shown as receipts. */
  papar_baris: number;
  /** Show agents how to connect to `/check/mcp` on the check page. Turn on once the deployed service answers there. */
  mcp_papar: boolean;
  /** Example name shown beside the check form (a reserved name; RFC 2606). */
  contoh: string;
  /** What public DNS said about that name on `hari`: the example answer under the form. Shown only while `domain` is `contoh`. */
  contoh_jawapan?: { domain: string; hari: string; semakan: Record<string, unknown> };
  /** SPF records of common mail providers, offered to a domain that takes mail and has none. */
  spf_pembekal: { nama: string; nilai: string }[];
}

export interface KonfigPantau {
  /** Offer the watch and run it. Its own switch: the domain check and the watcher do not read it. */
  aktif: boolean;
  /** Show the watch on the pages. Off until the service answers at /check/watch/api. */
  papar: boolean;
  /** Day it opened to the public (YYYY-MM-DD, UTC), as for the check. */
  dibuka: string;
  /**
   * How a request gets its agent. `A`: the agent calls for itself and the organisation allows it the DNS host.
   * `B`: the agent calls for the tenant under a tenant grant; Terminal 3 allows ten grantees, so past
   * `geran_maks` agents the public check's agent reads instead.
   */
  laluan: "A" | "B";
  geran_maks: number;
  /** Most domains watched at once, minutes between two reads of one, and days until a watch ends by itself. */
  siling_domain: number;
  selang_minit: number;
  tamat_hari: number;
  /** Credits sent to a new agent, sent again when it runs out, and how many times again. */
  dana_kredit: number;
  isi_semula_maks: number;
  /** Requests one address may make a day. */
  had_ip_sehari: number;
  /** Minutes to wait after a failed setup or read. */
  cuba_minit: number;
  /** Changes kept for the page of one watch. */
  had_perubahan: number;
  /** Shared with the public service: requests, results and stops. */
  folder: string;
  /** Agent keys, on this host only. */
  kunci_folder: string;
  /** Register and counts, on this host only. */
  state: string;
  /** Off switch: while this file exists nothing is set up or read; stops still work. */
  henti_fail: string;
  /** Messages about a watch in Telegram (ADR-0032). */
  telegram: {
    /** The bot's user name, without @. Empty = not offered. Needs `token_fail` and a public link `https://t.me/<bot>`. */
    bot: string;
    /** File with the bot's token, on this host only. */
    token_fail: string;
    api: string;
    /** Most messages sent in one run, and how long to wait for one answer. */
    had_sekali: number;
    tamat_ms: number;
    /** Off switch of the messages alone; empty = none. */
    henti_fail: string;
  };
}

export interface KonfigSiasat {
  /** Agent identity the triage session reads Cloudflare as. */
  agen: string;
  /** A `tabir cf` read inside the triage session tops its agent up once from the tenant when it ran dry (never below dana.henti_baki). */
  isi_sendiri: boolean;
  /** Claude Code launcher (`claude`, or a wrapper that picks an account). Empty = queue only, no triage. */
  arahan: string;
  model: string;
  hujah_tambahan: string[];
  /** Folders put in front of PATH for the session (cron's PATH has no Claude Code). */
  path_tambahan: string[];
  had_sehari: number;
  had_saat: number;
  bajet_minit: number;
  /** Extra read-only files the agent may open (a deploy registry, say). */
  rujukan: string[];
  /** Domain suffix -> local repo; its deploy tag file and recent git log become evidence. */
  repo_domain: Record<string, string>;
  git_jam: number;
  git_had: number;
  had_aksara: number;
  tahap: Record<string, "info" | "warn" | "critical">;
  corak_suntikan: string[];
}

export const LALAI_FAIL = fileURLToPath(new URL("../lalai.json", import.meta.url));

export interface Folder {
  konfig: string;
  state: string;
}

export function folder(env: NodeJS.ProcessEnv = process.env): Folder {
  const rumah = env.HOME || homedir();
  return {
    konfig: env.TABIR_KONFIG_DIR || join(env.XDG_CONFIG_HOME || join(rumah, ".config"), "tabir"),
    state: env.TABIR_STATE_DIR || join(env.XDG_STATE_HOME || join(rumah, ".local", "state"), "tabir"),
  };
}

function gabung(asas: unknown, atas: unknown): unknown {
  if (
    asas && atas && typeof asas === "object" && typeof atas === "object" &&
    !Array.isArray(asas) && !Array.isArray(atas)
  ) {
    const keluar: Record<string, unknown> = { ...(asas as Record<string, unknown>) };
    for (const [k, v] of Object.entries(atas as Record<string, unknown>)) {
      keluar[k] = k in keluar ? gabung(keluar[k], v) : v;
    }
    return keluar;
  }
  return atas === undefined ? asas : atas;
}

/** Expand `{konfig}`, `{state}` and a leading `~` in a configured path. */
export function kembang(laluan: string, f: Folder, env: NodeJS.ProcessEnv = process.env): string {
  const rumah = env.HOME || homedir();
  let p = laluan.replaceAll("{konfig}", f.konfig).replaceAll("{state}", f.state);
  if (p === "~" || p.startsWith("~/")) p = join(rumah, p.slice(1));
  return resolve(p);
}

export function laluanKonfig(env: NodeJS.ProcessEnv = process.env): string {
  return env.TABIR_KONFIG || join(folder(env).konfig, "tabir.json");
}

export function muat(env: NodeJS.ProcessEnv = process.env): Konfig {
  const f = folder(env);
  const lalai: unknown = JSON.parse(readFileSync(LALAI_FAIL, "utf8"));
  const fail = laluanKonfig(env);
  const pemilik: unknown = existsSync(fail) ? JSON.parse(readFileSync(fail, "utf8")) : {};
  const k = gabung(lalai, pemilik) as Konfig;
  k.penyewa.kunci_fail = kembang(k.penyewa.kunci_fail, f, env);
  k.agen.folder = kembang(k.agen.folder, f, env);
  k.t3.rekod_fail = kembang(k.t3.rekod_fail, f, env);
  if (k.t3.wasm) k.t3.wasm = kembang(k.t3.wasm, f, env);
  if (k.semak.wasm) k.semak.wasm = kembang(k.semak.wasm, f, env);
  k.semak.did_fail = kembang(k.semak.did_fail, f, env);
  for (const n of ["pelawat_fail", "hari_fail", "saluran_fail", "henti_fail", "token_fail"] as const) k.semak[n] = kembang(k.semak[n], f, env);
  k.semak.laluan.fail = kembang(k.semak.laluan.fail, f, env);
  for (const n of ["folder", "kunci_folder", "state", "henti_fail"] as const) k.pantau[n] = kembang(k.pantau[n], f, env);
  for (const n of ["token_fail", "henti_fail"] as const) if (k.pantau.telegram[n]) k.pantau.telegram[n] = kembang(k.pantau.telegram[n], f, env);
  k.state = kembang(k.state, f, env);
  k.rahsia.cincangan_fail = kembang(k.rahsia.cincangan_fail, f, env);
  k.periksa.laluan = k.periksa.laluan.map((p) => kembang(p, f, env));
  k.pengawal.dasar_fail = kembang(k.pengawal.dasar_fail, f, env);
  if (k.papan.keluaran) k.papan.keluaran = kembang(k.papan.keluaran, f, env);
  if (k.notify.arahan) k.notify.arahan = kembang(k.notify.arahan, f, env);
  if (k.siasat.arahan.includes("/")) k.siasat.arahan = kembang(k.siasat.arahan, f, env);
  k.siasat.rujukan = k.siasat.rujukan.map((p) => kembang(p, f, env));
  k.siasat.path_tambahan = k.siasat.path_tambahan.map((p) => kembang(p, f, env));
  k.siasat.repo_domain = Object.fromEntries(
    Object.entries(k.siasat.repo_domain).map(([d, p]) => [d.toLowerCase(), kembang(p, f, env)]),
  );
  return k;
}
