// Part A.8: security basics (OWASP top ones). We test, we do not guess.
import { describe, it, expect } from "vitest";
import { BASE, call, login, PHONES, mustSave, saveItem } from "./helpers";
import type { PaymentType } from "./types";

// A tiny real PNG (1x1 pixel)
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function upload(token: string | null, folder: string, data: Buffer | string, type: string, name = "x.png") {
  const form = new FormData();
  form.set("file", new Blob([typeof data === "string" ? data : new Uint8Array(data)], { type }), name);
  const res = await fetch(`${BASE}/api/v1/uploads?folder=${folder}`, {
    method: "POST",
    body: form,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function cookieLogin(phone: string) {
  const res = await fetch(`${BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.200.0.1" },
    body: JSON.stringify({ phone, password: "demo1234" }),
  });
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
}

describe("SQL injection", () => {
  it("search boxes treat SQL as plain text", async () => {
    const o = await login(PHONES.owner);
    for (const q of ["' OR 1=1 --", '\'; DROP TABLE "Shipment"; --', '" OR ""="', '1) UNION SELECT * FROM "User" --']) {
      for (const path of [
        `/shipments?q=${encodeURIComponent(q)}`,
        `/search?q=${encodeURIComponent(q)}`,
        `/customers?q=${encodeURIComponent(q)}`,
        `/pickup?q=${encodeURIComponent(q)}`,
      ]) {
        const r = await call(o, "GET", path);
        expect(r.status, path).toBe(200);
        expect(JSON.stringify(r.data)).not.toContain("passwordHash");
      }
    }
    expect((await call(o, "GET", "/shipments")).data.total).toBeGreaterThan(0); // the table is still there
  });

  it("strange values in filters do not crash (500)", async () => {
    const o = await login(PHONES.owner);
    for (const path of [
      "/shipments?status=HACK",
      "/shipments?from=not-a-date",
      "/shipments?page=-1&take=abc",
      "/reports/money?from=';--",
    ]) {
      const r = await call(o, "GET", path);
      expect(r.status, path).toBeLessThan(500);
    }
  });
});

describe("XSS", () => {
  it("a script in a name is saved as plain text and NOT run on pages", async () => {
    const c = await login(PHONES.boleCounter);
    const evil = `<script>alert(1)</script><img src=x onerror=alert(1)>`;
    const s = await mustSave(c, { extra: { sender: { phone: "0911" + String(Date.now()).slice(-6), name: evil } } });
    const res = await fetch(`${BASE}/print/${s.id}`, { headers: { authorization: `Bearer ${c}` } });
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<img src=x onerror");
  });

  it("pages cannot be put inside another website (clickjacking)", async () => {
    const res = await fetch(`${BASE}/login`);
    const xfo = res.headers.get("x-frame-options");
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(xfo === "DENY" || xfo === "SAMEORIGIN" || csp.includes("frame-ancestors")).toBe(true);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("CSRF", () => {
  it("a request from another website with the login cookie is refused", async () => {
    const cookie = await cookieLogin(PHONES.boleManager);
    expect(cookie).toContain("cms_session=");
    const res = await fetch(`${BASE}/api/v1/me/prefs`, {
      method: "PATCH",
      headers: { cookie, origin: "https://evil.example", "content-type": "application/json" },
      body: JSON.stringify({ menu: "x" }),
    });
    expect(res.status).toBe(403);
  });

  it("the same request from our own site works", async () => {
    const cookie = await cookieLogin(PHONES.boleManager);
    const res = await fetch(`${BASE}/api/v1/me/prefs`, {
      method: "PATCH",
      headers: { cookie, origin: BASE, "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBeLessThan(400);
  });

  it("the login cookie is HttpOnly and SameSite", async () => {
    const res = await fetch(`${BASE}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.200.0.2" },
      body: JSON.stringify({ phone: PHONES.boleCounter, password: "demo1234" }),
    });
    const sc = res.headers.get("set-cookie") ?? "";
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/SameSite=lax/i);
  });
});

describe("file uploads", () => {
  it("a worker can upload a real photo, and read it back when logged in", async () => {
    const c = await login(PHONES.boleCounter);
    const r = await upload(c, "proof", PNG, "image/png");
    expect(r.status).toBe(200);
    expect(r.data.url).toMatch(/^\/api\/v1\/files\/proof\//);
    const back = await fetch(BASE + r.data.url, { headers: { authorization: `Bearer ${c}` } });
    expect(back.status).toBe(200);
    expect((await fetch(BASE + r.data.url)).status).toBe(401); // not logged in
  });

  it("not logged in: upload refused", async () => {
    expect((await upload(null, "proof", PNG, "image/png")).status).toBe(401);
  });

  it("a file that says 'image/png' but is not a picture is refused", async () => {
    const c = await login(PHONES.boleCounter);
    expect((await upload(c, "proof", "<html><script>alert(1)</script></html>", "image/png")).status).toBe(400);
    expect((await upload(c, "proof", "MZ\x90\x00 fake exe", "image/jpeg")).status).toBe(400);
  });

  it("SVG (can hold scripts) and other types are refused for workers", async () => {
    const c = await login(PHONES.boleCounter);
    expect(
      (
        await upload(
          c,
          "proof",
          `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`,
          "image/svg+xml",
          "a.svg",
        )
      ).status,
    ).toBe(400);
    expect((await upload(c, "proof", "hello", "text/html", "a.html")).status).toBe(400);
  });

  it("a worker cannot change the company logo", async () => {
    const c = await login(PHONES.boleCounter);
    expect((await upload(c, "branding", PNG, "image/png")).status).toBe(403);
  });

  it("a bad folder name or a too big file is refused", async () => {
    const c = await login(PHONES.boleCounter);
    expect((await upload(c, "../../etc", PNG, "image/png")).status).toBe(400);
    const big = Buffer.concat([PNG, Buffer.alloc(7 * 1024 * 1024)]);
    expect([400, 413]).toContain((await upload(c, "proof", big, "image/png")).status);
  });

  it("files cannot be read outside the upload folder (path traversal)", async () => {
    const c = await login(PHONES.boleCounter);
    for (const p of [
      "../../package.json",
      "..%2F..%2Fpackage.json",
      "%2e%2e/%2e%2e/.env",
      "branding/../../package.json",
    ]) {
      const res = await fetch(`${BASE}/api/v1/files/${p}`, { headers: { authorization: `Bearer ${c}` } });
      const txt = await res.text();
      expect(txt).not.toContain('"dependencies"');
      expect(txt).not.toContain("DATABASE_URL");
    }
  });

  it("a payment proof link must be one of our uploaded files", async () => {
    const c = await login(PHONES.boleCounter);
    const types = (await call(c, "GET", "/shipments/form-data")).data.paymentTypes;
    const telebirr = types.find((t: PaymentType) => t.name === "telebirr");
    const r = await saveItem(c, {
      extra: { payment: { paymentTypeId: telebirr.id, proofUrl: "javascript:alert(1)" } },
    });
    expect(r.status).toBe(400);
  });
});

describe("sessions", () => {
  it("after logout the old token does not work", async () => {
    const r = await call(
      null,
      "POST",
      "/auth/login",
      { phone: PHONES.direCounter, password: "demo1234" },
      { "x-forwarded-for": "10.200.0.3" },
    );
    const t = r.data.token;
    expect((await call(t, "GET", "/auth/me")).status).toBe(200);
    await call(t, "POST", "/auth/logout");
    await new Promise((res) => setTimeout(res, 4500)); // session copy in memory lives max 4 s
    expect((await call(t, "GET", "/auth/me")).status).toBe(401);
  });

  it("a made-up token does not work", async () => {
    expect((await call("made-up-token", "GET", "/auth/me")).status).toBe(401);
  });
});

describe("photo files: private photos need a login (found while checking the Semgrep scan)", () => {
  it("a payment photo can't be read without login, also with ../ tricks through the public logo folder", async () => {
    const up = await upload(await login(PHONES.boleCounter), "proof", PNG, "image/png");
    expect(up.status).toBe(200);
    const name = up.data.url.replace("/api/v1/files/", ""); // proof/2026-12/abc.png
    expect((await fetch(`${BASE}/api/v1/files/${name}`)).status).toBe(401);
    for (const trick of [
      `branding/..%2F${name}`,
      `branding/%2e%2e/${name}`,
      `branding/..%5C${name}`,
      `branding%2F..%2F${name}`,
      `branding/x/..%2F..%2F${name}`,
    ]) {
      const r = await fetch(`${BASE}/api/v1/files/${trick}`);
      expect([400, 401, 404], trick).toContain(r.status);
    }
  });
  it("files outside the upload folder can never be read", async () => {
    const t = await login(PHONES.boleCounter);
    for (const trick of [
      "..%2F..%2F..%2Fetc%2Fpasswd",
      "%2e%2e/%2e%2e/%2e%2e/etc/passwd",
      "proof/..%2F..%2Fpackage.json",
      "..%2Fcargoms-test-uploads-x%2Fa.png",
    ]) {
      const r = await fetch(`${BASE}/api/v1/files/${trick}`, { headers: { authorization: `Bearer ${t}` } });
      expect([400, 404], trick).toContain(r.status);
    }
  });
});
