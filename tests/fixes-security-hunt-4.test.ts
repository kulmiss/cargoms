// Security hunt 4 (25 Dec 2026): small parts, no app and no database.
import { describe, it, expect } from "vitest";
import { placeOf } from "@/lib/https";
import { contentPolicy } from "@/lib/csp";
import { easyPassword } from "@/lib/password-rules";
import { sniffImage } from "@/lib/storage";

describe("S4-4 one place on the internet", () => {
  it("an IPv4 address stays as it is", () => {
    expect(placeOf("5.6.7.8")).toBe("5.6.7.8");
    expect(placeOf("::ffff:5.6.7.8")).toBe("5.6.7.8");
    expect(placeOf("")).toBe("");
  });
  it("all addresses of one IPv6 block are one place, another block is another place", () => {
    const same = ["2001:db8:1:7::1", "2001:0db8:0001:0007:a:b:c:d", "2001:DB8:1:7:ffff::"];
    for (const a of same) expect(placeOf(a), a).toBe("2001:db8:1:7::/64");
    expect(placeOf("2001:db8:1:8::1")).toBe("2001:db8:1:8::/64");
    expect(placeOf("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(placeOf("::1")).toBe("0:0:0:0::/64");
  });
});

describe("S4-9 easy passwords", () => {
  it("very common ones, one letter many times and the own phone number are too easy", () => {
    for (const p of ["123456", "PASSWORD", "aaaaaa", "000000", "+251911223344", "0911223344", "911 223 344"])
      expect(easyPassword(p, "+251911223344"), p).toBe(true);
  });
  it("others are fine", () => {
    for (const p of ["right-pass", "k3Jx9pQw", "0911223345", "blue cat 7"])
      expect(easyPassword(p, "+251911223344"), p).toBe(false);
  });
});

describe("S4-10 the safety header", () => {
  it("photos in cloud storage are allowed, nothing else is added", () => {
    const p = contentPolicy("/shipments", { NODE_ENV: "production", S3_PUBLIC_URL: "https://photos.example.com/x/" });
    expect(p).toMatch(/img-src [^;]*https:\/\/photos\.example\.com(;| )/);
    expect(p).not.toContain("unsafe-eval");
    expect(contentPolicy("/", { S3_PUBLIC_URL: "not a link" })).toContain("img-src 'self'");
  });
  it("uploaded files may run nothing", () => {
    expect(contentPolicy("/api/v1/files/branding/a.svg", {})).toMatch(/default-src 'none'.*sandbox/);
  });
});

describe("S4-11 hidden scripts in an SVG logo", () => {
  const svg = (inside: string) =>
    sniffImage(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${inside}</svg>`), true);
  it("a script with another first name, or a script name after a slash or a quote, is found", () => {
    expect(svg('<x:script xmlns:x="http://www.w3.org/2000/svg">alert(1)</x:script>')).toBeNull();
    expect(svg('<circle r="5"onload="alert(1)"/>')).toBeNull();
    expect(svg("<circle/onload=alert(1)>")).toBeNull();
    expect(svg('<a href="https://evil.example">x</a>')).toBeNull();
  });
  it("normal logos are still fine", () => {
    for (const s of ['<use href="#a"/>', '<image href="data:image/png;base64,AAAA"/>', '<use xlink:href="#a"/>'])
      expect(svg(s), s).toBe("image/svg+xml");
  });
});
