// The two waits of a visitor (ADR-0030): a check told to come back counts down and sends itself again, and the watch
// page shows the answer the watch was asked from until the agent's own arrives. Both scripts run whole, on a small document.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import lalai from "../../cli/lalai.json" with { type: "json" };
import { muatKamusPapan } from "../src/jana.ts";
import { cipta, jalankan, Nod, stor } from "./dom-olok.ts";

const SEMAKAN = { wujud: true, alamat: { ipv4: ["104.16.132.229"], ipv6: [] }, pertanyaan: 9, gagal: [] };
const JAWAPAN = { masa: "2026-12-23T03:10:09.000Z", semakan: SEMAKAN };
const MESEJ = "Too many checks are waiting right now.";
const teks = (awalan: string, b: "en" | "ms" = "en") =>
  Object.fromEntries(Object.entries(muatKamusPapan(b)).filter(([k]) => k.startsWith(awalan)).map(([k, v]) => [k.slice(awalan.length), v]));

type Balas = { status: number; isi: object; kepala?: Record<string, string> };

/** The check page with its form, a queue of answers, and what was sent. */
function halamanSemak(balasan: Balas[]) {
  const n = Object.fromEntries(["semak-data", "semak-borang", "semak-status", "semak-hasil", "semak-batal"].map((id) => [id, new Nod(id)])) as Record<string, Nod>;
  n["semak-data"]!.textContent = JSON.stringify({ bahasa: "en", api: "api", masa_ms: 60_000, ulang: { kali: 2, maks_s: 180 }, julat: [], teks: teks("semak.") });
  const [medan, butang] = [new Nod("input"), new Nod("button")];
  n["semak-borang"]!.anak = [medan, butang];
  n["semak-batal"]!.hidden = true;
  const dihantar: string[] = [];
  jalankan(["semak.js"], {
    document: { ...cipta, getElementById: (id: string) => n[id] ?? null, dispatchEvent: () => true },
    CustomEvent: class {}, sessionStorage: stor({}), Date, setTimeout, clearTimeout, setInterval, clearInterval,
    fetch: (_: string, i: { body: string }) => {
      dihantar.push((JSON.parse(i.body) as { domain: string }).domain);
      const b = balasan.shift()!;
      return Promise.resolve({ ok: b.status === 200, headers: new Headers(b.kepala), json: () => Promise.resolve(b.isi) });
    },
  });
  const semak = async (domain: string) => { medan.value = domain; n["semak-borang"]!.cetus("submit"); await vi.advanceTimersByTimeAsync(0); };
  return { medan, butang, status: n["semak-status"]!, hasil: n["semak-hasil"]!, batal: n["semak-batal"]!, dihantar, semak };
}
const sibuk = (saat: number): Balas => ({ status: 503, isi: { kod: "sibuk", mesej: MESEJ, cuba_semula: saat }, kepala: { "Retry-After": String(saat) } });
const ok: Balas = { status: 200, isi: JAWAPAN };

describe("a check told to wait", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("counts down, then sends the same name again and shows the answer without a second press", async () => {
    const h = halamanSemak([sibuk(3), ok]);
    await h.semak("shop.example.com");
    expect(h.status.textContent).toBe("Your turn in 3 s. The check then starts by itself.");
    expect(h.batal.hidden).toBe(false);
    expect(h.status.atribut["aria-live"]).toBe("off");
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.status.textContent).toMatch(/^Your turn in 2 s\./);
    expect(h.dihantar).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(h.dihantar).toEqual(["shop.example.com", "shop.example.com"]);
    expect(h.hasil.hidden).toBe(false);
    expect(h.hasil.textContent).toContain("shop.example.com");
    expect([h.status.textContent, h.batal.hidden, h.status.atribut["aria-live"]]).toEqual(["", true, "polite"]);
  });

  it("reads Retry-After when the body names no time", async () => {
    const h = halamanSemak([{ status: 503, isi: { kod: "sibuk", mesej: MESEJ }, kepala: { "Retry-After": "3" } }, ok]);
    await h.semak("shop.example.com");
    await vi.advanceTimersByTimeAsync(3000);
    expect(h.dihantar).toHaveLength(2);
  });

  it("stops after two more tries, with the service's own sentence", async () => {
    const h = halamanSemak([sibuk(3), sibuk(3), sibuk(3), ok]);
    await h.semak("shop.example.com");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.dihantar).toHaveLength(3);
    expect([h.status.textContent, h.status.className, h.batal.hidden]).toEqual([MESEJ, "semak-status ralat", true]);
  });

  it("is dropped by Cancel, and by typing something else", async () => {
    for (const lepas of ["batal", "taip"] as const) {
      const h = halamanSemak([sibuk(3), ok]);
      await h.semak("shop.example.com");
      if (lepas === "batal") h.batal.tekan();
      else { h.medan.value = "other.example.com"; h.medan.cetus("input"); }
      await vi.advanceTimersByTimeAsync(60_000);
      expect(h.dihantar, lepas).toHaveLength(1);
      expect([h.status.textContent, h.batal.hidden, h.butang.disabled], lepas).toEqual(["", true, false]);
      await h.semak("other.example.com");
      expect(h.dihantar, lepas).toEqual(["shop.example.com", "other.example.com"]);
    }
  });

  it("does not count down a wait longer than the config allows, such as the hourly limit", async () => {
    const h = halamanSemak([sibuk(181), ok]);
    await h.semak("shop.example.com");
    await vi.advanceTimersByTimeAsync(200_000);
    expect([h.dihantar.length, h.status.textContent]).toEqual([1, MESEJ]);
  });

  it("covers the longest wait the service gives a check at the front of the queue beside a watcher run", () => {
    expect(lalai.semak.ulang.kali).toBe(2);
    expect(lalai.semak.ulang.maks_s * 1000).toBeGreaterThanOrEqual(lalai.semak.laluan.jeda_ms);
  });
});

describe("the watch page before the agent's first answer", () => {
  interface Pantau {
    tawar: (doc: object, cfg: object, hasil: object) => { ringkas: Nod };
    lukis: (doc: object, kotak: Nod, cfg: object, j: object) => void;
  }
  const KUNCI = "c".repeat(32);
  const cfg = (b: "en" | "ms") => ({ api: "api", bahasa: b, ke: "watch/", hari: 30, julat: [], teks: teks("pantau.", b), semak: teks("semak.", b) });

  /** Press Watch on an answer about shop.example.com, then open the watch page in the same tab. */
  async function minta(b: "en" | "ms" = "en") {
    const sesi: Record<string, string> = {};
    const kekal: Record<string, string> = {};
    const ctx = jalankan<{ TabirPantau?: Pantau } & Record<string, unknown>>(["semak.js", "pantau.js"], {
      sessionStorage: stor(sesi), localStorage: stor(kekal), location: { assign: () => undefined },
      fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ kunci: KUNCI }) }),
    });
    const k = ctx.TabirPantau!;
    k.tawar(cipta, cfg(b), { domain: "shop.example.com", jawapan: JAWAPAN }).ringkas.cari("button")[0]!.tekan();
    await new Promise((r) => setTimeout(r, 0));
    const lukis = (j: object) => { const kotak = new Nod("div"); k.lukis(cipta, kotak, cfg(b), j); return kotak.textContent; };
    return { sesi, kekal, lukis };
  }

  it("shows the answer of that check, says where it is from, and lets the agent's own replace it", async () => {
    for (const [b, label] of [
      ["en", "From your check at 2026-12-23 03:10 UTC. Your own agent reads it next."],
      ["ms", "Daripada semakan anda pada 2026-12-23 03:10 UTC. Ejen anda sendiri membacanya selepas ini."],
    ] as const) {
      const { sesi, kekal, lukis } = await minta(b);
      expect(JSON.stringify(kekal)).not.toContain("shop.example.com");
      const isi = lukis({ domain: "shop.example.com" });
      expect(isi).toContain(label);
      expect(isi).toContain("104.16.132.229");
      const baharu = lukis({ domain: "shop.example.com", hasil: { status: "ok", masa: "2026-12-23T03:13:00Z", semakan: SEMAKAN, perubahan: [], seterusnya: "2026-12-23T04:13:00Z", tamat: "2027-01-22T03:13:00Z" } });
      expect(baharu).not.toContain(label);
      expect(sesi).toEqual({});
    }
  });

  it("keeps to the domain it was about", async () => {
    const { lukis } = await minta();
    const isi = lukis({ domain: "other.example.com" });
    expect(isi).toContain("Setting up an agent");
    expect(isi).not.toMatch(/From your check at|104\.16/);
  });

  it("does not promise a read while watching is paused", async () => {
    const { lukis } = await minta();
    const isi = lukis({ domain: "shop.example.com", dijeda: true });
    expect(isi).toContain("From your check at");
    expect(isi).not.toMatch(/reads it next|Setting up an agent/);
  });
});
