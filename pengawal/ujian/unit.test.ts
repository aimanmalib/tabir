import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { banding, normalkan } from "../src/beza.ts";
import { diabai, mestiKelabu, padanGlob, tlsDiBawah } from "../src/dasar.ts";
import { pemberitahuKonfig } from "../src/notify.ts";

describe("policy", () => {
  it("matches names with a simple glob, case-insensitively", () => {
    expect(padanGlob("*.grey.example.test", "a.b.grey.example.test")).toBe(true);
    expect(padanGlob("*.grey.example.test", "grey.example.test")).toBe(false);
    expect(padanGlob("live.example.test", "LIVE.example.test")).toBe(true);
    expect(padanGlob("live.example.test", "liveXexample.test")).toBe(false);
    const d = { mesti_kelabu: ["grey.example.test", "*.grey.example.test"], tls_min: {}, abai: [{ nama: "_acme-challenge.*", jenis: "txt" }] };
    expect(mestiKelabu(d, "grey.example.test") && mestiKelabu(d, "x.grey.example.test")).toBe(true);
    expect(diabai(d, "_acme-challenge.a.example.test", "TXT")).toBe(true);
    expect(diabai(d, "_acme-challenge.a.example.test", "CNAME")).toBe(false);
  });

  it("compares TLS versions numerically", () => {
    expect(tlsDiBawah("1.0", "1.2")).toBe(true);
    expect(tlsDiBawah("1.2", "1.2")).toBe(false);
    expect(tlsDiBawah("1.3", "1.2")).toBe(false);
  });
});

describe("diff", () => {
  const r = (o: Record<string, unknown>) => normalkan({ id: "a", name: "X.example.test", type: "a", content: "192.0.2.1", proxied: false, ttl: 1, ...o });

  it("normalises name and type", () => {
    expect(r({})).toEqual({ id: "a", nama: "x.example.test", jenis: "A", kandungan: "192.0.2.1", proxied: false, ttl: 1 });
  });

  it("classifies a proxied flip separately from other edits", () => {
    expect(banding([r({})], [r({ proxied: true, ttl: 300 })])[0]).toMatchObject({ jenis: "proxied_bertukar", medan: ["proxied", "ttl"] });
    expect(banding([r({})], [r({ ttl: 300 })])[0]).toMatchObject({ jenis: "diubah", medan: ["ttl"] });
  });

  it("falls back to name|type|content when a record has no id", () => {
    expect(banding([r({ id: "" })], [r({ id: "" })])).toEqual([]);
    expect(banding([r({ id: "" })], [r({ id: "", content: "192.0.2.2" })]).map((b) => b.jenis)).toEqual(["ditambah", "dibuang"]);
  });
});

describe("notifier", () => {
  it("calls the configured command with message, level and NOTIFY_KOD_KELUAR=1", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tabir-notify-"));
    try {
      const keluar = join(dir, "keluar.txt");
      const skrip = join(dir, "notify.sh");
      writeFileSync(skrip, `#!/bin/sh\nprintf '%s|%s|%s' "$1" "$2" "$NOTIFY_KOD_KELUAR" > "${keluar}"\n`);
      chmodSync(skrip, 0o755);
      await pemberitahuKonfig(skrip, 5000, { PATH: "/usr/bin:/bin" }, () => {})("hello there", "critical");
      expect(readFileSync(keluar, "utf8")).toBe("hello there|critical|1");
      writeFileSync(skrip, "#!/bin/sh\nexit 3\n");
      await expect(pemberitahuKonfig(skrip, 5000, {}, () => {})("x", "warn")).rejects.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("writes to stderr when no command is configured", async () => {
    const ralat: string[] = [];
    await pemberitahuKonfig("", 5000, {}, (s) => ralat.push(s))("hello", "warn");
    expect(ralat).toEqual(["[warn] hello"]);
  });
});
