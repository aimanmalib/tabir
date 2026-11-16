// Read one secret line without echo. On a terminal: raw mode, nothing printed
// back. From a pipe (a password manager, a test): the first line of stdin.
// The value never passes through argv or the environment.
import { TabirRalat } from "./klien.ts";

export function bacaRahsiaTersembunyi(gesaan: string, input: NodeJS.ReadStream = process.stdin): Promise<string> {
  if (!input.isTTY) {
    return new Promise((ok, gagal) => {
      const bahagian: Buffer[] = [];
      input.on("data", (b: Buffer) => bahagian.push(b));
      input.on("error", gagal);
      input.on("end", () => ok(Buffer.concat(bahagian).toString("utf8").split(/\r?\n/)[0] ?? ""));
    });
  }
  process.stderr.write(gesaan);
  return new Promise((ok, gagal) => {
    let nilai = "";
    const tamat = (ralat?: TabirRalat) => {
      input.setRawMode(false);
      input.pause();
      input.off("data", padaData);
      process.stderr.write("\n");
      if (ralat) gagal(ralat);
      else ok(nilai);
    };
    const padaData = (b: Buffer) => {
      for (const c of b.toString("utf8")) {
        if (c === "\r" || c === "\n") return tamat();
        if (c === "\u0003" || c === "\u0004") return tamat(new TabirRalat("meterai.batal", {}, 130));
        if (c === "\u007f" || c === "\b") nilai = nilai.slice(0, -1);
        else nilai += c;
      }
    };
    input.setRawMode(true);
    input.resume();
    input.on("data", padaData);
  });
}
