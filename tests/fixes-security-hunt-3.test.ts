// Security hunt 3 (23 Dec 2026): small parts, no app and no database. Each test failed before its fix.
import { describe, it, expect } from "vitest";
import { safeNext } from "@/lib/safe-next";
import { adminPasswordProblem } from "@/lib/https";
import { sniffImage } from "@/lib/storage";

describe("S3-5 the page after login is always a page of our own system", () => {
  it("keeps a normal page", () => {
    expect(safeNext("/shipments?status=SAVED")).toBe("/shipments?status=SAVED");
    expect(safeNext("/batches/abc#top")).toBe("/batches/abc#top");
  });
  it("never goes to another website", () => {
    const bad = [
      "/\\evil.com",
      "/\\/evil.com",
      "//evil.com",
      "/\t/evil.com",
      "/\n/evil.com",
      "https://evil.com",
      "javascript:alert(1)",
      "evil.com",
      "",
    ];
    for (const b of bad) expect(safeNext(b), JSON.stringify(b)).toBe("/");
    expect(safeNext(null)).toBe("/");
    expect(safeNext(undefined)).toBe("/");
  });
});

describe("S3-6 the first super admin password on a real web address", () => {
  const real = { NODE_ENV: "production", APP_URL: "https://cargo.example.com", TRUST_PROXY: "true" };
  it("refuses the example password, an easy one, a short one and an empty one", () => {
    for (const p of ["change-me-now", "Change-Me-Now", "demo1234", "short1", ""])
      expect(adminPasswordProblem({ ...real, SUPERADMIN_PASSWORD: p }), p).toMatch(/SUPERADMIN_PASSWORD/);
    expect(adminPasswordProblem(real)).toMatch(/SUPERADMIN_PASSWORD/);
  });
  it("allows a long password of your own", () => {
    expect(adminPasswordProblem({ ...real, SUPERADMIN_PASSWORD: "k3Jx9pQw2zR7vT1" })).toBeNull();
  });
  it("does not stop this computer, the office network, the staging copy, the demo website or development", () => {
    for (const u of ["http://localhost:3000", "http://192.168.1.20:3000", "https://cargoms.localhost"])
      expect(
        adminPasswordProblem({ NODE_ENV: "production", APP_URL: u, SUPERADMIN_PASSWORD: "change-me-now" }),
        u,
      ).toBeNull();
    expect(adminPasswordProblem({ ...real, DEMO_MODE: "true", SUPERADMIN_PASSWORD: "demo1234" })).toBeNull();
    expect(adminPasswordProblem({ ...real, NODE_ENV: "development", SUPERADMIN_PASSWORD: "change-me-now" })).toBeNull();
  });
});

describe("S3-3 an SVG logo is checked to its very end", () => {
  const svg = (inside: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${inside}</svg>`);
  it("a clean SVG logo is still allowed", () => {
    expect(sniffImage(svg('<circle r="5"/>'), true)).toBe("image/svg+xml");
  });
  it("a script after 200,000 letters is found", () => {
    const filler = `<!--${"a".repeat(200_100)}-->`;
    expect(sniffImage(svg(filler + "<script>alert(1)</script>"), true)).toBeNull();
    expect(sniffImage(svg(filler + '<a onclick="alert(1)">x</a>'), true)).toBeNull();
    // The same long file without a script is fine.
    expect(sniffImage(svg(filler + '<circle r="5"/>'), true)).toBe("image/svg+xml");
  });
});
