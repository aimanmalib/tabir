// Owner alerts. The watcher only CALLS the configured notifier
// (`notify.arahan "<message>" <level>`); it never builds its own channel.
import { execFile } from "node:child_process";

export type Tahap = "info" | "warn" | "critical";

export type Pemberitahu = (mesej: string, tahap: Tahap) => Promise<void>;

/**
 * Notifier from config. An empty `arahan` writes to stderr instead, so a
 * fresh install without a notifier still shows its alerts in the cron log.
 */
export function pemberitahuKonfig(
  arahan: string,
  hadMs: number,
  env: NodeJS.ProcessEnv,
  tulisRalat: (t: string) => void,
): Pemberitahu {
  if (!arahan) {
    return async (mesej, tahap) => tulisRalat(`[${tahap}] ${mesej}`);
  }
  return (mesej, tahap) =>
    new Promise((lulus, gagal) => {
      execFile(
        arahan,
        [mesej, tahap],
        { env: { ...env, NOTIFY_KOD_KELUAR: "1" }, timeout: hadMs },
        (e) => (e ? gagal(e) : lulus()),
      );
    });
}
