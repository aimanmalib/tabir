// Telegram messages of a domain watch (ADR-0032). Runs inside `tabir pantau tik`, on this host only: the bot's token
// never reaches the public service. The watch page links to the bot with a code made from the watch's id; the first
// chat that sends the code gets one message when something changes and one when the watch ends. No message names the
// domain. Of a chat only its number and language are kept, until its watch ends or it sends /stop.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { penterjemah, type Bahasa } from "./bahasa.ts";
import type { KonfigPantau } from "./konfig.ts";
import type { StorPantau, TelegramPantau } from "./pantau-stor.ts";

interface Sembang {
  chat: number;
  bahasa: Bahasa;
}
interface Mesej extends Sembang {
  apa: "sambung" | "tolak" | "ubah" | "tamat" | "putus";
  bahagian?: string[];
}
export interface DaftarTelegram {
  /** First update not yet read. */
  seterusnya: number;
  sambung: Record<string, Sembang>;
  /** Watches whose code was used; a code works once. */
  guna: string[];
  hantar: Mesej[];
}

export type Ambil = (url: string, init: RequestInit) => Promise<Pick<Response, "status" | "json">>;

/** The one-time code of a watch, as the page makes it from its key. */
export const kodTelegram = (id: string): string => createHash("sha256").update(`telegram:${id}`).digest("hex").slice(0, 32);

const MULA = /^\/start ([0-9a-f]{32})_(en|ms)$/;
const BOT = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;
const TOKEN = /^\d+:[A-Za-z0-9_-]+$/;

/** A refusal or silence of Telegram. It carries a code only: the request's address holds the token. */
class TelegramRalat extends Error {
  readonly status: number;
  constructor(status: number) {
    super(status ? `telegram_${status}` : "telegram_senyap");
    this.status = status;
  }
}

export class TelegramTik {
  private readonly k: KonfigPantau["telegram"];
  private readonly stor: StorPantau;
  private readonly ambil: Ambil;
  private readonly d: DaftarTelegram;
  private readonly hidup: boolean;
  /** Code of the first failure of this run. After one, nothing more is sent. */
  kod: string | null = null;

  /** `mati` = the watch's own switch is off: codes, stops and messages all wait or are dropped, and nothing is called. */
  constructor(k: KonfigPantau, stor: StorPantau, mati: boolean, ambil: Ambil = fetch) {
    this.k = k.telegram;
    this.stor = stor;
    this.ambil = ambil;
    this.d = stor.telegram();
    const { bot, token_fail, henti_fail } = this.k;
    this.hidup = !mati && BOT.test(bot) && existsSync(token_fail) && !(henti_fail && existsSync(henti_fail));
  }

  private simpan = () => this.stor.tulisTelegram(this.d);

  /** What the page says about a watch's messages; undefined = never connected. */
  keadaan = (id: string): TelegramPantau | undefined =>
    this.d.sambung[id] ? "ada" : this.d.guna.includes(id) ? "tamat" : undefined;

  private async panggil(kaedah: string, badan: object): Promise<unknown> {
    let status = 0;
    let j: { ok?: unknown; result?: unknown } | null;
    try {
      const token = readFileSync(this.k.token_fail, "utf8").trim();
      if (!TOKEN.test(token)) throw new TelegramRalat(0);
      const r = await this.ambil(`${this.k.api}/bot${token}/${kaedah}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(badan),
        redirect: "error", signal: AbortSignal.timeout(this.k.tamat_ms),
      });
      status = r.status;
      j = (await r.json()) as typeof j;
    } catch {
      // The cause may quote the address, and with it the token.
      throw new TelegramRalat(status === 200 ? 0 : status);
    }
    if (status !== 200 || j?.ok !== true) throw new TelegramRalat(status);
    return j.result;
  }

  /** Read what people sent the bot: a code from a watch page, or /stop. Everything else is passed over. */
  async terima(ids: string[]): Promise<void> {
    if (!this.hidup) return;
    let semua: unknown;
    try {
      semua = await this.panggil("getUpdates", { offset: this.d.seterusnya, timeout: 0, limit: 100, allowed_updates: ["message"] });
    } catch (e) {
      this.kod = (e as Error).message;
      return;
    }
    if (!Array.isArray(semua) || semua.length === 0) return;
    const kod = new Map(ids.map((id) => [kodTelegram(id), id]));
    for (const u of semua as { update_id?: unknown; message?: { text?: unknown; chat?: { id?: unknown; type?: unknown } } }[]) {
      if (!Number.isSafeInteger(u?.update_id)) continue;
      this.d.seterusnya = Math.max(this.d.seterusnya, (u.update_id as number) + 1);
      const { text, chat } = u.message ?? {};
      if (typeof text !== "string" || chat?.type !== "private" || !Number.isSafeInteger(chat.id)) continue;
      this.satu(text.trim(), chat.id as number, kod);
    }
    this.simpan();
  }

  private satu(teks: string, chat: number, kod: Map<string, string>): void {
    if (teks === "/stop") {
      const bahasa = Object.values(this.d.sambung).find((s) => s.chat === chat)?.bahasa;
      if (bahasa) {
        this.putuskan(chat);
        this.d.hantar.push({ chat, bahasa, apa: "putus" });
      }
      return;
    }
    const m = MULA.exec(teks);
    if (!m) return;
    const bahasa = m[2] as Bahasa;
    const id = kod.get(m[1]!);
    const milik = id !== undefined && this.d.sambung[id]?.chat === chat;
    if (id && !milik && !this.d.guna.includes(id)) {
      this.d.sambung[id] = { chat, bahasa };
      this.d.guna.push(id);
      this.tanda(id);
    } else if (!milik) {
      this.d.hantar.push({ chat, bahasa, apa: "tolak" });
      return;
    }
    this.d.hantar.push({ chat, bahasa, apa: "sambung" });
  }

  /** Put the new state on the watch's page, when the page has a result to carry it. */
  private tanda(id: string): void {
    const h = this.stor.permintaan(id) && this.stor.hasil(id);
    if (h) this.stor.tulisHasil(id, { ...h, telegram: this.keadaan(id) });
  }

  private putuskan(chat: number): void {
    this.d.hantar = this.d.hantar.filter((m) => m.chat !== chat);
    for (const id of Object.keys(this.d.sambung)) {
      if (this.d.sambung[id]!.chat !== chat) continue;
      delete this.d.sambung[id];
      this.tanda(id);
    }
  }

  ubah(id: string, bahagian: string[]): void {
    const s = this.d.sambung[id];
    if (!s) return;
    this.d.hantar.push({ ...s, apa: "ubah", bahagian });
    this.simpan();
  }

  /** The watch is over: one last message, and the chat is forgotten with it. */
  tamat(ids: Iterable<string>): void {
    for (const id of ids) {
      if (!this.d.guna.includes(id)) continue;
      const s = this.d.sambung[id];
      if (s) this.d.hantar.push({ ...s, apa: "tamat" });
      delete this.d.sambung[id];
      this.d.guna = this.d.guna.filter((x) => x !== id);
      this.simpan();
    }
  }

  private teks(m: Mesej): string {
    const t = penterjemah(m.bahasa);
    return t(`pantau.telegram.${m.apa}`, { bahagian: (m.bahagian ?? []).map((b) => t(`pantau.bahagian.${b}`)).join(", ") });
  }

  /**
   * Send what is waiting. Each message leaves the list before it goes out: after a crash or a silence nobody knows
   * whether it arrived, and one lost message is better than the same one again and again. Only a plain "later"
   * (429, 5xx) puts it back. While switched off, waiting messages are dropped, so no chat number is kept for them.
   */
  async hantar(): Promise<void> {
    if (!this.hidup) {
      if (this.d.hantar.length > 0) {
        this.d.hantar = [];
        this.simpan();
      }
      return;
    }
    for (let n = 0; n < this.k.had_sekali && !this.kod && this.d.hantar.length > 0; n++) {
      const m = this.d.hantar.shift()!;
      this.simpan();
      try {
        await this.panggil("sendMessage", { chat_id: m.chat, text: this.teks(m), link_preview_options: { is_disabled: true } });
      } catch (e) {
        const { status, message } = e as TelegramRalat;
        if (status === 400 || status === 403) {
          // Blocked the bot, or the chat is gone.
          this.putuskan(m.chat);
        } else {
          this.kod = message;
          if (status === 429 || status >= 500) this.d.hantar.unshift(m);
        }
        this.simpan();
      }
    }
  }

  /** Ask cron for a run every minute while a page could hand out a code or a message is waiting. */
  tandakan(adaPermintaan: boolean): void {
    this.stor.tulisTanya(this.hidup && (adaPermintaan || this.d.hantar.length > 0));
  }
}
