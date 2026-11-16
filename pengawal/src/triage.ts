// Drains the triage queue after a watcher run: one `siasat` session per
// queued change, at most `siasat.had_sehari` a day, within `siasat.bajet_minit`
// so the next hourly run is not held up. Each outcome becomes a line in
// sejarah.jsonl and one alert at the level its verdict maps to.
// No retry: a failed session is recorded and reported once.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Terjemah } from "../../cli/src/bahasa.ts";
import type { Konfig } from "../../cli/src/konfig.ts";
import type { Pemberitahu, Tahap } from "./notify.ts";
import { SiasatRalat, type Penilaian } from "./siasat.ts";
import { Stor, type BarisKeputusan, type Perubahan } from "./sejarah.ts";

export interface PilihanTriage {
  k: Konfig;
  t: Terjemah;
  beritahu: Pemberitahu;
  siasat: (p: Perubahan) => Promise<Penilaian>;
  sekarang: () => number;
  tulisRalat: (teks: string) => void;
}

export interface RingkasanTriage {
  disiasat: number;
  gagal: number;
  lebihan: number;
  baki: number;
}

export function failBarisan(k: Konfig): string {
  return join(k.state, "siasat", "barisan.jsonl");
}

function bacaBarisan(fail: string): Perubahan[] {
  if (!existsSync(fail)) return [];
  return readFileSync(fail, "utf8").split("\n").filter((x) => x.trim()).map((x) => JSON.parse(x) as Perubahan);
}

function tulisBarisan(fail: string, baki: Perubahan[]): void {
  const tmp = `${fail}.${process.pid}.tmp`;
  writeFileSync(tmp, baki.map((p) => JSON.stringify(p) + "\n").join(""), { mode: 0o600 });
  renameSync(tmp, fail);
}

function potong(s: string, had: number): string {
  const satu = s.replace(/\s+/g, " ").trim();
  return satu.length > had ? `${satu.slice(0, had - 1)}…` : satu;
}

export async function prosesBarisan(o: PilihanTriage): Promise<RingkasanTriage> {
  const { k, t } = o;
  const stor = new Stor(k.state);
  const fail = failBarisan(k);
  const barisan = bacaBarisan(fail);
  const r: RingkasanTriage = { disiasat: 0, gagal: 0, lebihan: 0, baki: barisan.length };
  // No launcher configured = queue only; the changes wait for one.
  if (barisan.length === 0 || !k.siasat.arahan) return r;
  const mula = o.sekarang();
  const hantar = async (mesej: string, tahap: Tahap) => {
    try {
      await o.beritahu(mesej, tahap);
    } catch (e) {
      o.tulisRalat(t("pengawal.notify_gagal", { tahap, ralat: e instanceof Error ? e.message : String(e) }));
    }
  };

  while (barisan.length > 0) {
    if (o.sekarang() - mula >= k.siasat.bajet_minit * 60_000) break;
    const p = barisan[0] as Perubahan;
    const rekod = p.selepas ?? p.sebelum;
    const asas: BarisKeputusan = {
      baris: "keputusan", larian: p.larian, zon_id: p.zon_id, rekod_id: rekod?.id ?? "", zon: p.zon, akaun: p.akaun,
      masa_kesan: p.masa, masa_keputusan: "", saat: 0, status: "ok",
    };
    const cap = (s: Partial<BarisKeputusan>) => {
      const kini = o.sekarang();
      stor.tambahKeputusan({
        ...asas, ...s,
        masa_keputusan: new Date(kini).toISOString(),
        saat: Math.round((kini - Date.parse(p.masa)) / 1000),
      });
    };
    const apa = {
      perubahan: t(`siasat.jenis.${p.jenis}`), nama: rekod?.nama ?? "", jenis: rekod?.jenis ?? "", zon: p.zon, akaun: p.akaun,
    };

    const st = stor.bacaState();
    const hari = new Date(o.sekarang()).toISOString().slice(0, 10);
    const kira = st.siasat?.hari === hari ? st.siasat : { hari, n: 0, lebihan: 0, amaran: false };
    if (kira.n >= k.siasat.had_sehari) {
      kira.lebihan++;
      r.lebihan++;
      cap({ status: "lebihan" });
      if (!kira.amaran) {
        await hantar(t("siasat.had_dicapai", { had: k.siasat.had_sehari }), "warn");
        kira.amaran = true;
      }
      stor.tulisState({ ...st, siasat: kira });
    } else {
      // Counted before the session starts, so a crash mid-session still uses up the slot.
      kira.n++;
      stor.tulisState({ ...st, siasat: kira });
      try {
        const n = await o.siasat(p);
        r.disiasat++;
        cap({
          keputusan: n.keputusan, sebab: n.sebab, bukti: n.bukti, tindakan_cadangan: n.tindakan_cadangan,
          ...(n.dinaikkan ? { dinaikkan: n.dinaikkan } : {}), alat: n.alat, dinafikan: n.dinafikan,
        });
        const tambahan = n.dinaikkan ? ` ${t("siasat.dinaikkan_suntikan")}` : "";
        await hantar(
          t("siasat.keputusan", {
            ...apa, label: t(`siasat.label.${n.keputusan}`),
            sebab: potong(n.sebab, k.siasat.had_aksara) + tambahan,
            tindakan: potong(n.tindakan_cadangan, k.siasat.had_aksara),
          }),
          (k.siasat.tahap[n.keputusan] ?? "warn") as Tahap,
        );
      } catch (e) {
        r.gagal++;
        const ralat = e instanceof SiasatRalat ? e.message : e instanceof Error ? e.message : String(e);
        cap({ status: "gagal", ralat: potong(ralat, k.siasat.had_aksara) });
        await hantar(t("siasat.gagal", { ...apa, ralat: potong(ralat, 160) }), "warn");
      }
    }
    barisan.shift();
    tulisBarisan(fail, barisan);
  }
  r.baki = barisan.length;
  return r;
}
