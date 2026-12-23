// The published pages and the public service together on one local port, with a made-up domain and no Terminal 3 call:
// for scripts/semak-pantau-pelayar.py. Usage: node scripts/pantau-olok.ts <empty folder>. Prints the port.
// POST /__hasil { kunci, jenis, telegram } stands in for the engine: "tenang" | "ubah" | "gagal" | "habis".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { SemakRespons } from "../cli/src/klien.ts";
import { muat } from "../cli/src/konfig.ts";
import { idKunci, StorPantau, type HasilPantau, type TelegramPantau } from "../cli/src/pantau-stor.ts";
import { janaKeluaran, tulis } from "../papan/src/jana.ts";
import type { Sumber } from "../papan/src/model.ts";
import { bina } from "../semak/src/jalan.ts";

const akar = process.argv[2];
if (!akar) throw new Error("usage: node scripts/pantau-olok.ts <empty folder>");
const k = muat({ HOME: akar, TABIR_KONFIG_DIR: join(akar, "konfig"), TABIR_STATE_DIR: join(akar, "state") });
Object.assign(k.semak, { aktif: true, mcp_papar: true });
Object.assign(k.papan, { url_awam: "https://tabir.example.test/" });
Object.assign(k.semak.had, { jeda_ms: 0 });
Object.assign(k.semak.laluan, { minit: [] });
Object.assign(k.pantau, { papar: true, had_ip_sehari: 100, telegram: { ...k.pantau.telegram, bot: "example_watch_bot" } });
mkdirSync(join(akar, "state", "semak"), { recursive: true });

const JAWAPAN: SemakRespons = {
  wujud: true, alamat: { ipv4: ["104.16.132.229", "192.0.2.44"], ipv6: ["2606:4700::6810:84e5"] },
  mel: { status: "ada", pelayan: ["mx1.mail-relay.example.net", "mx2.mail-relay.example.net"] }, spf: { status: "ada", dasar: "softfail" },
  dmarc: { status: "ada", dasar: "none", naik: 0 }, caa: { status: "tiada" }, dnssec: "ada", pertanyaan: 9, gagal: [],
};
const sumber = JSON.parse(readFileSync(new URL("../contoh/papan-sumber.json", import.meta.url), "utf8")) as Sumber;
sumber.pantau = { permintaan: 3, aktif: 2, did_sendiri: 3, panggilan: 41, kredit: 4141, ujian: 1 };
const keluar = join(akar, "keluar");
tulis(janaKeluaran(sumber, k), keluar);
const servis = bina(k, { semakDomain: async () => JAWAPAN }, () => undefined);
const stor = new StorPantau(k.pantau);

function hasil(jenis: string): HasilPantau {
  const kini = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const jam = 3_600_000;
  return {
    status: jenis === "gagal" || jenis === "habis" ? jenis : "ok", masa: iso(kini - 5 * 60_000), semakan: JAWAPAN, asas: {},
    perubahan: jenis === "tenang" ? [] : [{ masa: iso(kini - 3 * jam), bahagian: ["alamat", "mel"] }, { masa: iso(kini - 80 * jam), bahagian: ["dmarc"] }],
    seterusnya: iso(kini + 55 * 60_000), tamat: iso(kini + 21.4 * 24 * jam),
  };
}

const s = createServer((req, res) => {
  const laluan = (req.url ?? "/").split("?")[0]!;
  if (laluan === "/check/api" || laluan === "/check/watch/api") {
    servis.emit("request", req, res);
  } else if (laluan === "/__hasil") {
    let b = "";
    req.on("data", (x) => (b += String(x))).on("end", () => {
      const { kunci, jenis, telegram } = JSON.parse(b) as { kunci: string; jenis: string; telegram?: TelegramPantau };
      stor.tulisHasil(idKunci(kunci), { ...hasil(jenis), telegram });
      res.end("{}");
    });
  } else {
    const f = join(keluar, laluan.replaceAll("..", ""), laluan.endsWith("/") ? "index.html" : "");
    if (!existsSync(f)) res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }).end(readFileSync(join(keluar, laluan.startsWith("/ms/") ? "ms" : "", "404.html")));
    else res.writeHead(200, { "Content-Type": f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".svg") ? "image/svg+xml" : "application/octet-stream" }).end(readFileSync(f));
  }
});
s.listen(0, "127.0.0.1", () => {
  writeFileSync(join(akar, "port"), String((s.address() as AddressInfo).port));
  process.stdout.write(`${(s.address() as AddressInfo).port}\n`);
});
