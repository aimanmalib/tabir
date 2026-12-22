import { describe, expect, it } from "vitest";
import { namaDomain } from "../src/nama.ts";
import { alamatPelawat, julat, kunciAlamat } from "../src/pelawat.ts";

describe("domain names", () => {
  it.each([
    ["example.com", "example.com"],
    ["  Shop.Example.COM. ", "shop.example.com"],
    ["bücher.example", "xn--bcher-kva.example"],
    ["例え.jp", "xn--r8jz45g.jp"],
    ["a.b.c.d.example.com", "a.b.c.d.example.com"],
  ])("accepts %s", (masuk, keluar) => expect(namaDomain(masuk)).toBe(keluar));

  it.each([
    "", " ", ".", "localhost", "com", "example..com", "-a.example.com", "a-.example.com", "a_b.example.com",
    "192.0.2.1", "0x7f.1", "2130706433", "127.1", "::1", "[::1]", "2001:db8::1",
    "https://example.com", "example.com/path", "example.com:80", "user@example.com", "ex%61mple.com", "exa mple.com",
    "example.com\nx.com", "printer.local", "db.internal", "1.0.0.127.in-addr.arpa", "a.test", "example.123",
    "a.b.c.d.e.example.com", `${"a".repeat(64)}.com`, `${"a.".repeat(130)}com`,
    null, undefined, 7, {}, ["example.com"],
  ])("refuses %j", (masuk) => expect(namaDomain(masuk)).toBeNull());
});

describe("visitor address", () => {
  const dari = { proksi: julat(["10.0.0.0/8", "fd00::/8"]), cloudflare: julat(["173.245.48.0/20", "2400:cb00::/32"]) };
  const h = (xff?: string, cf?: string) => ({ ...(xff ? { "x-forwarded-for": xff } : {}), ...(cf ? { "cf-connecting-ip": cf } : {}) });

  it("believes the Cloudflare header only when the hop before our proxy is Cloudflare", () => {
    expect(alamatPelawat("10.0.1.5", h("173.245.48.9", "198.51.100.7"), dari)).toBe("198.51.100.7");
    expect(alamatPelawat("::ffff:10.0.1.5", h("2400:cb00::1", "2001:db8::7"), dari)).toBe("2001:db8::7");
    expect(alamatPelawat("10.0.1.5", h("203.0.113.4", "198.51.100.7"), dari)).toBe("203.0.113.4");
  });

  it("takes the last forwarded hop, not one the visitor wrote", () => {
    expect(alamatPelawat("10.0.1.5", h("173.245.48.9, 203.0.113.4", "198.51.100.7"), dari)).toBe("203.0.113.4");
  });

  it("ignores both headers when the peer is not our proxy", () => {
    expect(alamatPelawat("203.0.113.9", h("173.245.48.9", "198.51.100.7"), dari)).toBe("203.0.113.9");
  });

  it("falls back to the hop it does know when a header is not an address", () => {
    expect(alamatPelawat("10.0.1.5", h("173.245.48.9", "junk"), dari)).toBe("173.245.48.9");
    expect(alamatPelawat("10.0.1.5", h("junk"), dari)).toBe("10.0.1.5");
  });

  it("counts one IPv6 /64 as one visitor", () => {
    const a = kunciAlamat("2001:db8:0:1::1");
    expect(kunciAlamat("2001:0db8:0:1:ffff:2:3:4")).toBe(a);
    expect(kunciAlamat("2001:db8:0:2::1")).not.toBe(a);
    expect(kunciAlamat("192.0.2.1")).toBe("192.0.2.1");
  });

  it("refuses a range that is not one", () => {
    expect(() => julat(["10.0.0.0"])).toThrow();
    expect(() => julat(["x/8"])).toThrow();
  });
});
