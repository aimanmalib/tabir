// Telegram messages of a watch (ADR-0032) through the whole engine, with a fake Terminal 3 and a fake Telegram.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SemakRespons } from "../src/klien.ts";
import { muat, type Konfig } from "../src/konfig.ts";
import { idKunci, tik, type KlienPantau } from "../src/pantau.ts";
import { StorPantau } from "../src/pantau-stor.ts";
import { kodTelegram, type Ambil, type DaftarTelegram } from "../src/pantau-telegram.ts";
import { lari, rumahSementara, type Rumah } from "./bantu.ts";

const MINIT = 60_000;
const DOMAIN = "shop.example.com";
const TOKEN = `1:${"x".repeat(12)}`;
const JAWAPAN: SemakRespons = {
  wujud: true, alamat: { ipv4: ["192.0.2.1"], ipv6: [] }, mel: { status: "tiada" }, spf: { status: "ada", dasar: "fail" },
  dmarc: { status: "ada", dasar: "reject", naik: 0 }, caa: { status: "tiada" }, dnssec: "tiada", pertanyaan: 7, gagal: [],
};

let r: Rumah;
let k: Konfig;
let stor: StorPantau;
let kini: number;
let jawapan: SemakRespons;
/** What people sent the bot and Telegram still holds; what the bot sent; every call. */
let masuk: { update_id: number; message?: object }[];
let keluar: { chat_id: number; text: string }[];
let panggilan: string[];
/** Answer of the next sendMessage calls instead of 200; "senyap" = no answer. */
let tolak: (number | "senyap")[];
let bacaRosak: number | null;

const ambil: Ambil = async (url, init) => {
  const kaedah = url.split("/").pop()!;
  expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/${kaedah}`);
  panggilan.push(kaedah);
  const badan = JSON.parse(init.body as string) as { offset: number; chat_id: number; text: string };
  const jawab = (status: number, result: unknown = null) => ({ status, json: async () => ({ ok: status === 200, result }) });
  if (kaedah === "getUpdates") {
    if (bacaRosak) return jawab(bacaRosak);
    masuk = masuk.filter((u) => u.update_id >= badan.offset);
    return jawab(200, masuk);
  }
  const t = tolak.shift();
  if (t === "senyap") throw new TypeError(`fetch failed: ${url}`);
  if (t) return jawab(t);
  keluar.push({ chat_id: badan.chat_id, text: badan.text });
  return jawab(200);
};
const t3 = {
  ciptaAgen: async () => ({ did: `did:t3n:${"1".repeat(40)}`, kunci: "kunci", key_id: "k" }), danaAgen: async () => undefined,
  izinHos: async () => undefined, geran: async () => undefined, bakiPenyewa: async () => 1_000_000,
  semakSebagai: async () => jawapan, semakDomain: async () => jawapan,
} as KlienPantau;

beforeEach(() => {
  r = rumahSementara({ akaun: ["utama"], pantau: { telegram: { bot: "example_watch_bot" } } });
  writeFileSync(join(r.konfig, "t3.json"), JSON.stringify({ penyewa_did: `did:t3n:${"a".repeat(40)}`, org_did: `did:t3n:${"b".repeat(40)}` }));
  writeFileSync(join(r.konfig, "telegram.token"), `${TOKEN}\n`);
  k = muat(r.env);
  stor = new StorPantau(k.pantau);
  stor.sedia();
  kini = Date.UTC(2026, 10, 16, 12, 5, 0);
  jawapan = JAWAPAN;
  masuk = [];
  keluar = [];
  panggilan = [];
  tolak = [];
  bacaRosak = null;
});
afterEach(() => r.buang());

const jalan = async (n = 1) => {
  let h = null;
  for (let i = 0; i < n; i++, kini += MINIT) h = await tik({ k, klien: async () => t3, sekarang: () => kini, ambil });
  return h!;
};
let bil = 0;
const minta = (): string => {
  const id = idKunci(`tg-${++bil}`);
  stor.tulisPermintaan({ id, domain: DOMAIN, masa: new Date(kini).toISOString(), sumber: "awam" });
  return id;
};
let nombor = 100;
const tulis = (text: string, chat = 7, type = "private") => masuk.push({ update_id: ++nombor, message: { text, chat: { id: chat, type }, from: { first_name: "Someone" } } });
const mula = (id: string, bahasa = "en") => `/start ${kodTelegram(id)}_${bahasa}`;
const daftar = () => JSON.parse(readFileSync(join(k.pantau.state, "telegram.json"), "utf8")) as DaftarTelegram;
const tanya = () => existsSync(join(k.pantau.state, "telegram-tanya"));
const ubahIp = (ip: string) => { jawapan = { ...JAWAPAN, alamat: { ipv4: [ip], ipv6: [] } }; };
/** A connected watch with its first answer, and the "connected" message out of the way. */
async function disambung(): Promise<string> {
  const id = minta();
  await jalan(2);
  tulis(mula(id));
  await jalan();
  expect(keluar.splice(0)).toHaveLength(1);
  return id;
}

describe("a chat connected from the watch page", () => {
  it("gets one message for a change and one at the end, none for a read without news, and none names the domain", async () => {
    const id = minta();
    tulis(mula(id, "ms"));
    await jalan();
    expect(keluar[0]).toMatchObject({ chat_id: 7, text: expect.stringContaining("Disambungkan") });
    await jalan();
    expect(stor.hasil(id)!.telegram).toBe("ada");
    await jalan(60);
    expect(keluar).toHaveLength(1);
    ubahIp("192.0.2.9");
    await jalan(60);
    expect(keluar).toHaveLength(2);
    expect(keluar[1]!.text).toContain("alamat web");
    kini += 30 * 24 * 60 * MINIT;
    await jalan(3);
    expect(keluar).toHaveLength(3);
    expect(keluar[2]!.text).toContain("sudah tamat");
    expect(JSON.stringify(keluar)).not.toContain(DOMAIN);
    // The chat is forgotten with the watch, and nobody asks Telegram any more.
    expect(daftar()).toEqual({ seterusnya: nombor + 1, sambung: {}, guna: [], hantar: [] });
    expect(tanya()).toBe(false);
  });

  it("keeps the chat's number and language, and nothing else of what Telegram says", async () => {
    const id = await disambung();
    expect(daftar()).toEqual({ seterusnya: nombor + 1, sambung: { [id]: { chat: 7, bahasa: "en" } }, guna: [id], hantar: [] });
  });

  it("is told about a stop pressed on the page", async () => {
    stor.hentikan(await disambung());
    await jalan(2);
    expect(keluar.map((m) => m.text)).toEqual([expect.stringContaining("has ended")]);
  });

  it("ends the messages with /stop, while the watch goes on and its page says so", async () => {
    const id = await disambung();
    tulis("/stop");
    await jalan();
    ubahIp("192.0.2.9");
    await jalan(60);
    expect(keluar.map((m) => m.text)).toEqual([expect.stringContaining("Stopped")]);
    expect(stor.hasil(id)).toMatchObject({ telegram: "tamat", perubahan: [{ bahagian: ["alamat"] }] });
    expect(daftar().sambung).toEqual({});
  });
});

describe("the code", () => {
  it("works once: another chat is refused, also after /stop, and the first chat is not told twice about a change", async () => {
    const id = await disambung();
    tulis(mula(id), 8);
    tulis(mula(id), 7);
    await jalan();
    expect(keluar.splice(0).map((m) => [m.chat_id, /does not work/.test(m.text)])).toEqual([[8, true], [7, false]]);
    tulis("/stop");
    tulis(mula(id), 8);
    await jalan();
    expect(keluar.map((m) => m.chat_id)).toEqual([7, 8]);
    expect(daftar().sambung).toEqual({});
  });

  it("is ignored from a group, and other text gets no reply", async () => {
    const id = minta();
    tulis(mula(id), -5, "group");
    tulis("hello");
    tulis(`/start ${id}`);
    masuk.push({ update_id: ++nombor });
    await jalan(2);
    expect(keluar).toEqual([]);
    expect(daftar()).toEqual({ seterusnya: nombor + 1, sambung: {}, guna: [], hantar: [] });
  });
});

describe("when Telegram does not help", () => {
  it("still reads the domain, says only a code, and never quotes the token", async () => {
    const id = await disambung();
    ubahIp("192.0.2.9");
    tolak = ["senyap"];
    kini += 60 * MINIT;
    const h = await jalan();
    expect(h).toMatchObject({ apa: "baca", telegram: "telegram_senyap" });
    expect(JSON.stringify(h)).not.toContain(TOKEN);
    expect(stor.hasil(id)!.perubahan).toHaveLength(1);
    // Nobody knows whether it arrived, so it is not sent again.
    await jalan(2);
    expect(keluar).toEqual([]);
  });

  it("sends later after 429 or 503, and stops writing to a chat that blocked the bot", async () => {
    const id = await disambung();
    ubahIp("192.0.2.9");
    kini += 60 * MINIT;
    tolak = [429, 503];
    expect((await jalan()).telegram).toBe("telegram_429");
    expect((await jalan()).telegram).toBe("telegram_503");
    expect((await jalan()).telegram).toBeUndefined();
    expect(keluar).toHaveLength(1);
    ubahIp("192.0.2.10");
    tolak = [403];
    await jalan(60);
    expect(keluar).toHaveLength(1);
    expect(daftar().sambung).toEqual({});
    expect(stor.hasil(id)!.telegram).toBe("tamat");
  });

  it("sends nothing in a run whose first call was refused", async () => {
    await disambung();
    ubahIp("192.0.2.9");
    kini += 60 * MINIT;
    bacaRosak = 401;
    expect(await jalan()).toMatchObject({ apa: "baca", telegram: "telegram_401" });
    expect(keluar).toEqual([]);
    bacaRosak = null;
    await jalan();
    expect(keluar).toHaveLength(1);
  });

  it("sends no more than the limit in one run", async () => {
    k.pantau.telegram.had_sekali = 3;
    for (let c = 1; c <= 5; c++) tulis(`/start ${"0".repeat(32)}_en`, c);
    minta();
    await jalan();
    expect(keluar).toHaveLength(3);
    await jalan();
    expect(keluar).toHaveLength(5);
  });
});

describe("switched off", () => {
  it("makes no call without a bot, without a token, or behind either off switch, and the watch reads as before", async () => {
    const mati: (() => void)[] = [
      () => { k.pantau.telegram.bot = ""; },
      () => { k.pantau.telegram.token_fail = join(r.konfig, "tiada"); },
      () => { k.pantau.telegram.henti_fail = join(r.konfig, "tabir.json"); },
    ];
    for (const buat of mati) {
      k = muat(r.env);
      buat();
      const id = minta();
      await jalan(4);
      expect(stor.hasil(id)?.status).toBe("ok");
      expect(tanya()).toBe(false);
    }
    expect(panggilan).toEqual([]);
  });

  it("calls nobody while the watch's own switch is on, and drops what was waiting", async () => {
    await disambung();
    ubahIp("192.0.2.9");
    kini += 60 * MINIT;
    tolak = [429];
    await jalan();
    expect(daftar().hantar).toHaveLength(1);
    writeFileSync(k.pantau.henti_fail, "");
    panggilan = [];
    expect((await jalan()).apa).toBe("mati");
    expect(panggilan).toEqual([]);
    expect(daftar().hantar).toEqual([]);
    expect(tanya()).toBe(false);
  });
});

it("asks for a run every minute as long as a page can hand out a code", async () => {
  minta();
  await jalan(5);
  expect(tanya()).toBe(true);
  expect(panggilan).toEqual(Array(5).fill("getUpdates"));
});

it("tells the operator in the run's own line, with exit 1", async () => {
  // No `ambil` reaches the command line, so an address nobody listens on stands in for a Telegram that is down.
  writeFileSync(join(r.konfig, "tabir.json"), JSON.stringify({ akaun: ["utama"], pantau: { telegram: { bot: "example_watch_bot", api: "http://127.0.0.1:1" } } }));
  const h = await lari(["pantau", "tik"], r.env, { pantau: () => t3 });
  expect(h.kod).toBe(1);
  expect(h.keluar).toContain("Telegram did not take a call, will try again (telegram_senyap).");
  expect(h.keluar + h.ralat).not.toContain(TOKEN);
});
