// The `siasat` triage agent: one non-interactive Claude Code session per
// detected change. It may only run read commands of `tabir cf` (pinned to the
// `siasat` agent) and Read a short list of files; everything else is denied.
// The change itself is untrusted data, escaped so it cannot close its marker.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { KonfigSiasat } from "../../cli/src/konfig.ts";
import type { Perubahan } from "./sejarah.ts";

export const KEPUTUSAN = ["dijangka", "perlu_semak", "mencurigakan"] as const;
export type Keputusan = (typeof KEPUTUSAN)[number];

export interface Hasil {
  keputusan: Keputusan;
  sebab: string;
  bukti: string[];
  tindakan_cadangan: string;
}

/** What the session did, from its stream: tool name plus command or file. */
export interface Alat {
  nama: string;
  input: string;
}

export interface Penilaian extends Hasil {
  /** Set when code raised the verdict (record text that addresses the agent). */
  dinaikkan?: "suntikan";
  alat: Alat[];
  dinafikan: number;
}

export class SiasatRalat extends Error {
  readonly kod: string;
  constructor(kod: string, butiran = "") {
    super(butiran ? `${kod}: ${butiran}` : kod);
    this.kod = kod;
  }
}

const AKAR = fileURLToPath(new URL("../../", import.meta.url));
export const FAIL_PROMPT = join(AKAR, "pengawal", "siasat-prompt.md");
export const FAIL_SKILL = join(AKAR, "kemahiran", "tabir", "SKILL.md");
const TABIR_BIN = join(AKAR, "cli", "bin", "tabir.mjs");

// Safety policy, not a tunable: the only tools that exist in the session,
// and the only commands within them that run without a prompt (none is shown).
const ALAT_ADA = "Bash,Read";
const BASH_BENAR = ["Bash(tabir cf zon *)", "Bash(tabir cf dns *)", "Bash(tabir cf tetapan *)"];
const ALAT_DILARANG = [
  "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch", "Agent", "Task", "Glob", "Grep", "Bash(tabir cf purge *)",
];

/** JSON with <, > and & escaped: valid JSON that cannot open or close a marker. */
export function dataSelamat(nilai: unknown): string {
  return JSON.stringify(nilai, null, 2)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}

/** Record text that talks to the agent. Checked in code so the verdict floor does not depend on the model. */
export function nampakSuntikan(p: Perubahan, corak: string[]): boolean {
  const teks = [p.sebelum, p.selepas]
    .filter((r) => r !== null)
    .flatMap((r) => [r.nama, r.kandungan])
    .join("\n");
  return corak.some((c) => new RegExp(c, "iu").test(teks));
}

function bukanKosong(v: unknown, had: number): v is string {
  return typeof v === "string" && v.trim().length > 0 && v.length <= had;
}

/** The last JSON object in the text that has a valid verdict, or a named error. */
export function sahkan(teks: string, hadAksara: number): Hasil {
  const tamat = teks.lastIndexOf("}");
  let calon: unknown;
  for (let i = teks.indexOf("{"); i !== -1 && i < tamat; i = teks.indexOf("{", i + 1)) {
    try {
      const v: unknown = JSON.parse(teks.slice(i, tamat + 1));
      if (v && typeof v === "object" && "keputusan" in v) {
        calon = v;
        break;
      }
    } catch {
      // not a JSON object starting here; try the next brace
    }
  }
  if (!calon) throw new SiasatRalat("siasat_tiada_json");
  const o = calon as Record<string, unknown>;
  if (!KEPUTUSAN.includes(o.keputusan as Keputusan)) throw new SiasatRalat("siasat_keputusan_tidak_sah", String(o.keputusan));
  // Twice the asked length: a little slack, but no essay passes into an alert.
  if (!bukanKosong(o.sebab, hadAksara * 2)) throw new SiasatRalat("siasat_sebab_tidak_sah");
  if (!bukanKosong(o.tindakan_cadangan, hadAksara * 2)) throw new SiasatRalat("siasat_tindakan_tidak_sah");
  const bukti = o.bukti ?? [];
  if (!Array.isArray(bukti) || bukti.length > 20 || !bukti.every((b) => bukanKosong(b, 500))) {
    throw new SiasatRalat("siasat_bukti_tidak_sah");
  }
  return {
    keputusan: o.keputusan as Keputusan,
    sebab: o.sebab as string,
    bukti: bukti as string[],
    tindakan_cadangan: o.tindakan_cadangan as string,
  };
}

/** Raise `dijangka` to `perlu_semak` when the record text addresses the agent. */
export function lantai(h: Hasil, suntikan: boolean): Hasil & { dinaikkan?: "suntikan" } {
  return suntikan && h.keputusan === "dijangka" ? { ...h, keputusan: "perlu_semak", dinaikkan: "suntikan" } : h;
}

export interface Bahan {
  agen: string;
  bahasa: string;
  baca: string[];
  perubahan: Perubahan;
  sejarahDeploy: string;
}

export function binaPrompt(templat: string, skill: string, b: Bahan): string {
  const isi: Record<string, string> = {
    agen: b.agen,
    bahasa: b.bahasa === "ms" ? "Malay (Bahasa Melayu)" : "English",
    baca: b.baca.length ? b.baca.map((f) => `  - ${f}`).join("\n") : "  - (none)",
    perubahan: dataSelamat(b.perubahan),
    sejarah_deploy: b.sejarahDeploy ? dataSelamat(b.sejarahDeploy) : "(none)",
    skill: skill.replace(/^---\n[\s\S]*?\n---\n/, "").trim(),
  };
  // One pass, so a placeholder inside substituted data is never expanded.
  return templat.replace(/\{\{([a-z_]+)\}\}/g, (m, n: string) => isi[n] ?? m);
}

/**
 * Read rules for the listed files. A symlinked file is checked against its
 * target, so the target gets a rule of its own (a live triage was denied a
 * symlinked reference file before this).
 */
export function aturanBaca(baca: string[], sebenar: (f: string) => string = realpathSync): string[] {
  const laluan = baca.flatMap((f) => {
    try {
      return [f, sebenar(f)];
    } catch {
      return [f];
    }
  });
  return [...new Set(laluan)].map((f) => `Read(/${f})`);
}

/** Arguments for Claude Code; the prompt goes through stdin (the tool lists are variadic). */
export function hujahClaude(k: KonfigSiasat, baca: string[], sebenar?: (f: string) => string): string[] {
  const benar = [...BASH_BENAR, ...aturanBaca(baca, sebenar)];
  return [
    "-p", "--model", k.model, "--output-format", "stream-json", "--verbose",
    "--tools", ALAT_ADA, "--allowedTools", benar.join(","), "--disallowedTools", ALAT_DILARANG.join(","),
    "--permission-mode", "dontAsk", "--strict-mcp-config", "--setting-sources", "project",
    "--no-session-persistence", ...k.hujah_tambahan,
  ];
}

/** Final text, tool uses and permission denials from a stream-json transcript. */
export function bacaStrim(stdout: string): { teks: string; alat: Alat[]; dinafikan: number; ralat: boolean } {
  const alat: Alat[] = [];
  let teks = "";
  let dinafikan = 0;
  let ralat = false;
  for (const baris of stdout.split("\n")) {
    if (!baris.trim().startsWith("{")) continue;
    let e: Record<string, unknown>;
    try {
      e = JSON.parse(baris) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (e.type === "assistant") {
      const isi = ((e.message as { content?: unknown[] } | undefined)?.content ?? []) as Record<string, unknown>[];
      for (const c of isi) {
        if (c.type !== "tool_use") continue;
        const i = (c.input ?? {}) as Record<string, unknown>;
        alat.push({ nama: String(c.name), input: String(i.command ?? i.file_path ?? "").slice(0, 300) });
      }
    } else if (e.type === "result") {
      teks = String(e.result ?? "");
      ralat = e.is_error === true;
      dinafikan = Array.isArray(e.permission_denials) ? e.permission_denials.length : 0;
    }
  }
  return { teks, alat, dinafikan, ralat };
}

export interface Keluaran {
  kod: number | null;
  stdout: string;
  stderr: string;
}

export type Jalankan = (
  arahan: string,
  hujah: string[],
  input: string,
  o: { env: NodeJS.ProcessEnv; cwd: string; hadMs: number },
) => Promise<Keluaran>;

const HAD_BAIT = 4_000_000;

/** Spawn with stdin, a hard timeout and a bounded output buffer. */
export const jalankanProses: Jalankan = (arahan, hujah, input, o) =>
  new Promise((lulus) => {
    const c = spawn(arahan, hujah, { env: o.env, cwd: o.cwd, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const masa = setTimeout(() => c.kill("SIGTERM"), o.hadMs);
    c.stdout.on("data", (d: Buffer) => {
      if (stdout.length < HAD_BAIT) stdout += d.toString("utf8");
    });
    c.stderr.on("data", (d: Buffer) => {
      if (stderr.length < HAD_BAIT) stderr += d.toString("utf8");
    });
    c.on("error", (e) => {
      clearTimeout(masa);
      lulus({ kod: null, stdout, stderr: stderr + e.message });
    });
    c.on("close", (kod) => {
      clearTimeout(masa);
      lulus({ kod, stdout, stderr });
    });
    c.stdin.on("error", () => {});
    c.stdin.end(input);
  });

/** A `tabir` on PATH for the session's Bash rule, pointing at this checkout. */
function sediaBin(folder: string): string {
  const bin = join(folder, "bin");
  mkdirSync(bin, { recursive: true, mode: 0o700 });
  const pautan = join(bin, "tabir");
  rmSync(pautan, { force: true });
  symlinkSync(TABIR_BIN, pautan);
  return bin;
}

/** Repo for a record name: exact domain or a subdomain of one in `repo_domain`. */
export function repoUntuk(nama: string, peta: Record<string, string>): string | undefined {
  const n = nama.toLowerCase();
  const padan = Object.keys(peta)
    .filter((d) => n === d || n.endsWith(`.${d}`))
    .sort((a, b) => b.length - a.length)[0];
  return padan ? peta[padan] : undefined;
}

export interface PilihanSiasat {
  k: KonfigSiasat;
  bahasa: string;
  /** State folder: the session works in an empty folder under it. */
  state: string;
  env: NodeJS.ProcessEnv;
  jalankan: Jalankan;
}

async function logGit(o: PilihanSiasat, repo: string): Promise<string> {
  // Strip GIT_* so a hook environment never points git at another repo.
  const env = Object.fromEntries(Object.entries(o.env).filter(([n]) => !n.startsWith("GIT_")));
  const r = await o.jalankan(
    "git",
    ["-C", repo, "log", `--since=${o.k.git_jam} hours ago`, "-n", String(o.k.git_had), "--format=%h %cI %s"],
    "",
    { env, cwd: repo, hadMs: 15_000 },
  );
  return r.kod === 0 ? r.stdout.trim() : "";
}

/** Run one triage session for one change. Throws SiasatRalat when it cannot give a verdict. */
export async function siasat(o: PilihanSiasat, p: Perubahan): Promise<Penilaian> {
  const folder = join(o.state, "siasat");
  const kerja = join(folder, "kerja");
  mkdirSync(kerja, { recursive: true, mode: 0o700 });
  const baca = [...o.k.rujukan, join(o.state, "sejarah.jsonl")].filter((f) => existsSync(f));
  const nama = (p.selepas ?? p.sebelum)?.nama ?? "";
  const repo = repoUntuk(nama, o.k.repo_domain);
  let sejarahDeploy = "";
  if (repo && existsSync(repo)) {
    const tag = join(repo, "deploy", "CURRENT_TAG");
    if (existsSync(tag)) baca.push(tag);
    const log = await logGit(o, repo);
    if (log) sejarahDeploy = `git log (${o.k.git_jam} h):\n${log}`;
  }
  const prompt = binaPrompt(readFileSync(FAIL_PROMPT, "utf8"), readFileSync(FAIL_SKILL, "utf8"), {
    agen: o.k.agen, bahasa: o.bahasa, baca, perubahan: p, sejarahDeploy,
  });
  const env: NodeJS.ProcessEnv = {
    ...o.env,
    TABIR_AGEN: o.k.agen,
    TABIR_AGEN_KUNCI: o.k.agen,
    PATH: [sediaBin(folder), dirname(process.execPath), ...o.k.path_tambahan, o.env.PATH ?? "/usr/bin:/bin"].join(":"),
  };
  const r = await o.jalankan(o.k.arahan, hujahClaude(o.k, baca), prompt, { env, cwd: kerja, hadMs: o.k.had_saat * 1000 });
  const s = bacaStrim(r.stdout);
  if (r.kod !== 0 || s.ralat) {
    throw new SiasatRalat("siasat_sesi_gagal", `rc ${r.kod ?? "timeout"} ${(s.teks || r.stderr).slice(-200)}`);
  }
  const h = lantai(sahkan(s.teks, o.k.had_aksara), nampakSuntikan(p, o.k.corak_suntikan));
  return { ...h, alat: s.alat, dinafikan: s.dinafikan };
}
