// Security hunt 4 (25 Dec 2026): attacks on the real running test app. Each test failed before its fix.
import { describe, it, expect } from "vitest";
import { BASE, call, login, loginWithCode, PHONES, mustSave } from "./helpers";
import { testDb } from "./db";

let ipN = Math.floor(Math.random() * 200);
const ip = () => ({ "x-forwarded-for": `10.44.${Math.floor(++ipN / 250)}.${ipN % 250}` }); // a new "internet address"
let phoneN = 0;
const newPhone = () => "+2519" + String(Date.now() + ++phoneN).slice(-8);

/** A new counter worker, only for one test (so locks do not touch the demo accounts). */
async function worker(password = "right-pass") {
  const sa = await login(PHONES.superAdmin);
  const like = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.boleCounter } });
  const phone = newPhone();
  const r = await call(sa, "POST", "/users", {
    name: "Hunt Four",
    phone,
    password,
    roleId: like.roleId,
    branchId: like.branchId,
  });
  if (r.status !== 200) throw new Error(JSON.stringify(r.data));
  return { id: r.data.user.id as string, phone, password };
}

describe("S4-1 many guesses at the same moment do not get around the account lock", () => {
  it("40 wrong passwords with the right one between them, all at once: the right one does not get in", async () => {
    const w = await worker();
    const tries = Array.from({ length: 40 }, (_, i) => `wrong-${i}`);
    tries.splice(15, 0, w.password);
    const all = await Promise.all(
      tries.map((password) => call(null, "POST", "/auth/login", { phone: w.phone, password }, ip())),
    );
    expect(all[15].status).toBe(423);
    expect(all.filter((r) => r.status === 200)).toHaveLength(0);
    expect(await testDb.session.count({ where: { userId: w.id } })).toBe(0);
  });
});

describe('S4-2 "Change my password" can not be used to guess the password', () => {
  it("after 5 wrong tries it stops, also for the right password", async () => {
    const w = await worker();
    const t = (await call(null, "POST", "/auth/login", { phone: w.phone, password: w.password }, ip())).data.token;
    const change = (current: string) => call(t, "POST", "/auth/password", { current, password: "brand-new-1" });
    const answers: number[] = [];
    for (let i = 0; i < 5; i++) answers.push((await change(`wrong-${i}`)).status);
    expect(answers).toEqual([400, 400, 400, 400, 423]);
    expect((await change(w.password)).status).toBe(423);
  });
  it("one wrong try and then the right one works, and the count starts again", async () => {
    const w = await worker();
    const t = (await call(null, "POST", "/auth/login", { phone: w.phone, password: w.password }, ip())).data.token;
    expect((await call(t, "POST", "/auth/password", { current: "nope", password: "brand-new-1" })).status).toBe(400);
    expect((await call(t, "POST", "/auth/password", { current: w.password, password: "brand-new-1" })).status).toBe(
      200,
    );
    expect((await testDb.user.findUniqueOrThrow({ where: { id: w.id } })).failedLogins).toBe(0);
  });
});

describe("S4-3 password codes by SMS: the limit of 3 in one hour holds", () => {
  it("15 asks at the same moment make 3 codes, not 15", async () => {
    const w = await worker();
    const all = await Promise.all(
      Array.from({ length: 15 }, () => call(null, "POST", "/auth/forgot", { phone: w.phone }, ip())),
    );
    expect(all.every((r) => r.status === 200)).toBe(true); // the same answer for everybody
    expect(await testDb.passwordResetCode.count({ where: { userId: w.id } })).toBe(3);
  });
});

describe("S4-4 guessing tracking codes", () => {
  it("many guesses at the same moment: only 5 are looked up, then a right code is not shown", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const from = { "x-forwarded-for": `10.45.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
    const codes = Array.from({ length: 60 }, (_, i) => `XXX-${10000 + i}`);
    codes.splice(20, 0, s.code);
    const pages = await Promise.all(codes.map((c) => fetch(`${BASE}/t/${c}`, { headers: from }).then((r) => r.text())));
    // The internet can change the order, so the right code can be one of the first 5. What always counts:
    // only 5 wrong codes are looked up, and after that the right code is not shown.
    expect(pages.filter((p) => p.includes("We can not find this code")).length).toBeLessThanOrEqual(5);
    expect(await fetch(`${BASE}/t/${s.code}`, { headers: from }).then((r) => r.text())).not.toContain(
      "Saved at the branch",
    );
    // Another visitor still sees it.
    expect(await fetch(`${BASE}/t/${s.code}`, { headers: ip() }).then((r) => r.text())).toContain(
      "Saved at the branch",
    );
  });
  it("changing the last half of an IPv6 address does not give new tries", async () => {
    const net = `2001:db8:${Math.floor(Math.random() * 60000).toString(16)}:7`;
    for (let i = 1; i <= 6; i++)
      await fetch(`${BASE}/t/XXX-2000${i}`, { headers: { "x-forwarded-for": `${net}::${i}` } });
    const page = await fetch(`${BASE}/t/XXX-20009`, { headers: { "x-forwarded-for": `${net}:a:b:c:d` } });
    expect(await page.text()).toContain("Please answer this first");
  });
});

describe("S4-5 the super admin stays hidden in the quick search", () => {
  it("the owner does not find the super admin by name or phone, the super admin does", async () => {
    const o = await login(PHONES.owner);
    const sa = await login(PHONES.superAdmin);
    const me = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.superAdmin } });
    const find = async (t: string, q: string) =>
      (await call(t, "GET", `/search?q=${encodeURIComponent(q)}`)).data.workers.map((w: { id: string }) => w.id);
    for (const q of [me.name, me.phone]) {
      expect(await find(o, q), q).not.toContain(me.id);
      expect(await find(sa, q), q).toContain(me.id);
    }
  });
});

describe("S4-6 too big requests are stopped early", () => {
  const MB = 1024 * 1024;
  /** Sends the bytes in pieces, without saying the size first. */
  const pieces = (mb: number) => {
    let left = mb;
    return new ReadableStream({
      pull(c) {
        if (left-- <= 0) return c.close();
        c.enqueue(new Uint8Array(MB).fill(97));
      },
    });
  };
  const send = (path: string, mb: number, headers: Record<string, string>) =>
    fetch(`${BASE}/api/v1${path}`, { method: "POST", body: pieces(mb), headers, duplex: "half" } as RequestInit).then(
      (r) => r.status,
      () => 413, // the server closed the line: also stopped
    );
  it("a stranger can not send megabytes to the address for Twilio", async () => {
    expect(await send("/messages/status", 5, { "content-type": "application/x-www-form-urlencoded" })).toBe(413);
  });
  it("a photo upload that hides its size stops at the limit", async () => {
    const t = await login(PHONES.boleCounter);
    const type = "multipart/form-data; boundary=x";
    expect(await send("/uploads?folder=proof", 20, { "content-type": type, authorization: `Bearer ${t}` })).toBe(413);
  });
});

describe("S4-7 one worker can not fill the disk with photos", () => {
  it("after 200 photos in one hour the next one is refused", async () => {
    const w = await worker();
    const t = (await call(null, "POST", "/auth/login", { phone: w.phone, password: w.password }, ip())).data.token;
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
    const up = async () => {
      const f = new FormData();
      f.set("file", new Blob([png], { type: "image/png" }), "a.png");
      const h = { authorization: `Bearer ${t}` };
      return (await fetch(`${BASE}/api/v1/uploads?folder=proof`, { method: "POST", body: f, headers: h })).status;
    };
    const first: number[] = [];
    for (let i = 0; i < 10; i++) first.push(...(await Promise.all(Array.from({ length: 20 }, up))));
    expect(first.every((s) => s === 200)).toBe(true);
    expect(await up()).toBe(429);
  });
});

describe("S4-8 a login ends after 30 days", () => {
  it("an old login does not work any more, also when it was used a moment ago", async () => {
    const w = await worker();
    const t = (await call(null, "POST", "/auth/login", { phone: w.phone, password: w.password }, ip())).data.token;
    const days = (n: number) => new Date(Date.now() - n * 864e5);
    await testDb.session.updateMany({ where: { userId: w.id }, data: { createdAt: days(29) } });
    expect((await call(t, "GET", "/auth/me")).status).toBe(200);
    await testDb.session.updateMany({ where: { userId: w.id }, data: { createdAt: days(31) } });
    await new Promise((r) => setTimeout(r, 4500)); // the short copy in memory lives 4 seconds
    expect((await call(t, "GET", "/auth/me")).status).toBe(401);
  });
});

describe("S4-9 very easy passwords", () => {
  it("a new worker, a new password and a changed password can not be 123456 or the phone number", async () => {
    const sa = await login(PHONES.superAdmin);
    const w = await worker();
    const t = (await call(null, "POST", "/auth/login", { phone: w.phone, password: w.password }, ip())).data.token;
    const like = await testDb.user.findUniqueOrThrow({ where: { id: w.id } });
    const local = "0" + w.phone.slice(4);
    for (const password of ["123456", "Password", "111111", "qwerty123", w.phone, local]) {
      const set = await call(sa, "POST", `/users/${w.id}/password`, { password });
      expect(set.status, password).toBe(400);
      expect(set.data.error).toMatch(/too easy/);
      expect((await call(t, "POST", "/auth/password", { current: w.password, password })).status, password).toBe(400);
    }
    const add = { name: "Easy", phone: newPhone(), password: "123456", roleId: like.roleId, branchId: like.branchId };
    expect((await call(sa, "POST", "/users", add)).status).toBe(400);
    expect((await loginWithCode(w.phone, w.password, undefined, ip())).status).toBe(200); // nothing changed
  });
});

describe("S4-11 an uploaded picture opened in its own tab can never run code", () => {
  it("the photo has the strongest safety header (the general one had replaced it)", async () => {
    const t = await login(PHONES.boleCounter);
    const f = new FormData();
    f.set("file", new Blob([Buffer.from("89504e470d0a1a0a0000000d49484452", "hex")], { type: "image/png" }), "a.png");
    const h = { authorization: `Bearer ${t}` };
    const up = await fetch(`${BASE}/api/v1/uploads?folder=proof`, { method: "POST", body: f, headers: h });
    const { url } = await up.json();
    const csp = (await fetch(BASE + url, { headers: h })).headers.get("content-security-policy") ?? "";
    expect(csp).toContain("sandbox");
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toContain("script-src");
  });
});

describe("S4-10 the browser may load scripts and send data only to our own site", () => {
  it("the safety header says so on staff pages and customer pages", async () => {
    for (const p of ["/login", "/welcome", "/track"]) {
      const csp = (await fetch(BASE + p, { headers: ip() })).headers.get("content-security-policy") ?? "";
      for (const part of ["default-src 'self'", "script-src 'self'", "connect-src 'self'", "frame-src 'self'"])
        expect(csp, `${p} ${part}`).toContain(part);
    }
  });
});
