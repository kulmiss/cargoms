// Security round 2, phase 2: HTTPS is required on the real website.
import { describe, it, expect } from "vitest";
import { appUrlProblem, dbPasswordProblem, httpsCheck, ipFrom } from "@/lib/https";

const H = (h: Record<string, string>) => (n: string) => h[n.toLowerCase()] ?? null;
const SITE = { APP_URL: "https://cargo.example.com", TRUST_PROXY: "true" };

describe("visitor address (for the 'too many tries' limit)", () => {
  it("cannot be faked when the app is not behind Caddy", () => {
    expect(ipFrom(H({ "x-forwarded-for": "1.2.3.4" }), { APP_URL: "http://localhost:3000" })).toBe("");
    expect(ipFrom(H({ "x-real-ip": "1.2.3.4" }), { APP_URL: "http://localhost:3000" })).toBe("");
  });
  it("is read from Caddy when the app is behind Caddy", () => {
    expect(ipFrom(H({ "x-forwarded-for": "5.6.7.8, 10.0.0.2" }), SITE)).toBe("5.6.7.8");
  });
});

describe("HTTPS on the real website", () => {
  it("sends a plain http page to the https address", () => {
    const r = httpsCheck("GET", "/shipments?x=1", H({ "x-forwarded-proto": "http" }), SITE);
    expect(r).toEqual({ status: 308, location: "https://cargo.example.com/shipments?x=1" });
  });
  it("refuses a plain http save (no redirect for POST)", () => {
    expect(httpsCheck("POST", "/api/v1/shipments", H({ "x-forwarded-proto": "http" }), SITE)?.status).toBe(403);
  });
  it("refuses a request that went around Caddy (no proxy header)", () => {
    expect(httpsCheck("POST", "/api/v1/auth/login", H({}), SITE)?.status).toBe(403);
  });
  it("lets https through and the health check always works", () => {
    expect(httpsCheck("GET", "/", H({ "x-forwarded-proto": "https" }), SITE)).toBeNull();
    expect(httpsCheck("GET", "/api/health", H({}), SITE)).toBeNull();
  });
  it("does nothing on a laptop (http://localhost)", () => {
    expect(httpsCheck("POST", "/api/v1/auth/login", H({}), { APP_URL: "http://localhost:3000" })).toBeNull();
  });
});

describe("start-up check", () => {
  it("refuses a real web address without https", () => {
    expect(appUrlProblem({ APP_URL: "http://cargo.example.com", NODE_ENV: "production" })).toMatch(/https/);
  });
  it("allows https, this computer, and the office network", () => {
    for (const u of [
      "https://cargo.example.com",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://192.168.1.20:3000",
      "http://10.0.0.5",
      "http://cargo.local",
      "http://cargoserver:3000",
    ])
      expect(appUrlProblem({ APP_URL: u, NODE_ENV: "production", TRUST_PROXY: "true" }), u).toBeNull();
  });
  it("asks for TRUST_PROXY with an https address", () => {
    expect(appUrlProblem({ APP_URL: "https://cargo.example.com", NODE_ENV: "production" })).toMatch(/TRUST_PROXY/);
  });
});

describe("database password on a real web address", () => {
  const real = { NODE_ENV: "production", APP_URL: "https://cargo.example.com", TRUST_PROXY: "true" };
  const db = (pw: string) => `postgresql://postgres:${pw}@db:5432/cargoms`;
  it("stops the app when the password is still 'postgres'", () => {
    expect(dbPasswordProblem({ ...real, DATABASE_URL: db("postgres") })).toMatch(/DB_PASSWORD/);
    expect(dbPasswordProblem({ ...real, DATABASE_URL: "postgresql://postgres@db:5432/cargoms" })).toMatch(
      /DB_PASSWORD/,
    );
  });
  it("allows a strong password", () => {
    expect(dbPasswordProblem({ ...real, DATABASE_URL: db("k3Jx9-pQw2zR7vT1") })).toBeNull();
  });
  it("allows 'postgres' on this computer, the office network and the staging copy", () => {
    for (const u of ["http://localhost:3000", "http://192.168.1.20:3000", "https://cargoms.localhost"])
      expect(dbPasswordProblem({ NODE_ENV: "production", APP_URL: u, DATABASE_URL: db("postgres") }), u).toBeNull();
  });
  it("does nothing when not in production (development)", () => {
    expect(dbPasswordProblem({ ...real, NODE_ENV: "development", DATABASE_URL: db("postgres") })).toBeNull();
  });
});
