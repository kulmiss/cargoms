// Security hunt 3 (23 Dec 2026): tests on the real running test app. Each test failed before its fix.
import { describe, it, expect } from "vitest";
import { BASE, call, login, PHONES, mustSave } from "./helpers";
import { testDb } from "./db";

describe("S3-1 the logo and the login picture must be our own uploaded files", () => {
  it("a link to another website (or a script link) is refused, an uploaded picture and an empty one are fine", async () => {
    const o = await login(PHONES.owner);
    const before = (await call(o, "GET", "/settings")).data.settings.branding;
    const bad = [
      { logoUrl: "https://evil.example/pixel.png" },
      { loginImageUrl: "https://evil.example/pixel.png" },
      { logoUrl: "//evil.example/pixel.png" },
      { logoUrl: "javascript:alert(1)" },
      { loginImageUrl: "data:image/svg+xml,<svg onload=alert(1)>" },
      { logoUrl: "/api/v1/files/proof/2026-12/abc.png" }, // a payment photo is not a logo
      { logoUrl: "/api/v1/files/branding/../proof/abc.png" },
    ];
    for (const b of bad) {
      const r = await call(o, "PATCH", "/settings", { branding: { ...before, ...b } });
      expect(r.status, JSON.stringify(b)).toBe(400);
      expect(r.data.error, JSON.stringify(b)).toMatch(/upload the picture/);
    }
    const now = (await call(o, "GET", "/settings")).data.settings.branding;
    expect(now).toEqual(before);
    const good = await call(o, "PATCH", "/settings", {
      branding: {
        ...before,
        logoUrl: "/api/v1/files/branding/2026-12/0123456789abcdef01234567.png",
        loginImageUrl: "",
      },
    });
    expect(good.status).toBe(200);
    expect((await call(o, "PATCH", "/settings", { branding: before })).status).toBe(200);
  });
});

describe('S3-4 "Send again" for messages has a limit', () => {
  it("the same message goes out 4 times in one hour at most (the first one and 3 more)", async () => {
    const c = await login(PHONES.boleCounter);
    const d = await login(PHONES.direCounter);
    const s = await mustSave(c);
    // The messages of a new item are made just after the save answers: wait for the first one.
    let m = await testDb.messageLog.findFirst({ where: { shipmentId: s.id }, orderBy: { createdAt: "asc" } });
    for (let i = 0; !m && i < 50; i++) {
      await new Promise((r) => setTimeout(r, 100));
      m = await testDb.messageLog.findFirst({ where: { shipmentId: s.id }, orderBy: { createdAt: "asc" } });
    }
    if (!m) throw new Error("The new item got no message.");
    // Wait until both first messages (sender and receiver) are there, so the count below is steady.
    await new Promise((r) => setTimeout(r, 500));
    const answers: number[] = [];
    for (let i = 0; i < 6; i++) answers.push((await call(d, "POST", `/messages/${m.id}/resend`)).status);
    expect(answers).toEqual([200, 200, 200, 429, 429, 429]);
    const last = await call(d, "POST", `/messages/${m.id}/resend`);
    expect(last.data.error).toMatch(/Please wait/);
    const rows = await testDb.messageLog.count({ where: { shipmentId: s.id, to: m.to, kind: m.kind } });
    expect(rows).toBe(4);
  });

  it("a test message (it belongs to no item) can not be sent again by a branch worker", async () => {
    const m = await testDb.messageLog.create({
      data: { to: "+251911223344", body: "Test message for the security hunt.", kind: "TEST", status: "SENT" },
    });
    const c = await login(PHONES.boleCounter);
    expect((await call(c, "POST", `/messages/${m.id}/resend`)).status).toBe(404);
    expect(await testDb.messageLog.count({ where: { to: m.to, kind: "TEST", body: m.body } })).toBe(1);
    await testDb.messageLog.delete({ where: { id: m.id } });
  });
});

describe("S3-8 safety headers", () => {
  it("pages allow forms only to our own site, no plugins and no changed base address", async () => {
    const res = await fetch(`${BASE}/login`);
    const csp = res.headers.get("content-security-policy") ?? "";
    for (const part of ["frame-ancestors 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'"])
      expect(csp, part).toContain(part);
  });
});

describe("S3-9 a new password stops a half-done login with the old password", () => {
  it("the login ticket of the owner is removed when the super admin sets a new password", async () => {
    const sa = await login(PHONES.superAdmin);
    const role = await testDb.role.findUniqueOrThrow({ where: { key: "owner" } });
    const phone = "+2519" + String(Date.now()).slice(-8);
    const made = await call(sa, "POST", "/users", {
      name: "Ticket Test",
      phone,
      password: "oldpass123",
      roleId: role.id,
    });
    expect(made.status).toBe(200);
    // Step 1 of the login with the old password: the server gives a ticket for step 2.
    const step1 = await call(null, "POST", "/auth/login", { phone, password: "oldpass123" });
    expect(step1.data.ticket).toBeTruthy();
    expect(await testDb.loginTicket.count({ where: { userId: made.data.user.id } })).toBe(1);
    expect((await call(sa, "POST", `/users/${made.data.user.id}/password`, { password: "newpass456" })).status).toBe(
      200,
    );
    expect(await testDb.loginTicket.count({ where: { userId: made.data.user.id } })).toBe(0);
    // The old ticket does not work any more.
    expect((await call(null, "POST", "/auth/2fa/setup", { ticket: step1.data.ticket })).status).toBe(401);
    await call(sa, "PATCH", `/users/${made.data.user.id}`, { active: false });
  });
});
