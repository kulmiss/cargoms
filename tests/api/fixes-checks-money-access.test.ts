// Bug fixes from rounds 7 to 22: input checks (weight, cities, names, time zones), tracking page, money at the same moment, who may open what, and other small fixes.
// Each test failed BEFORE its fix. The code in each test name (like R23-1) is the bug-hunt round and bug number (evidence: bug-hunt/evidence/R7-*).
import { describe, it, expect } from "vitest";
import { call, login, PHONES, mustSave, saveItem, category, shipment, BASE } from "./helpers";

describe("R7-1 weight and price always match", () => {
  it("a weight with many decimals is saved with 2 decimals, and the price uses that same weight", async () => {
    const c = await login(PHONES.boleCounter);
    const kg = await category("Large or heavy (per kg)");
    const s = await mustSave(c, { box: { categoryId: kg.id, weightKg: 2.555 } });
    const sh = await shipment(s.id);
    const box = sh.boxes[0];
    expect(box.weightKg).toBe(2.56);
    // Price of the same box with exactly 1 kg tells us the price per kg.
    const one = await shipment((await mustSave(c, { box: { categoryId: kg.id, weightKg: 1 } })).id);
    const perKg = one.boxes[0].price;
    expect(box.price).toBe(Math.round(perKg * 2.56 * 100 + 1e-9) / 100);
  });

  it("a weight under 0.01 kg is refused (it would be saved as 0 kg)", async () => {
    const c = await login(PHONES.boleCounter);
    const kg = await category("Large or heavy (per kg)");
    const r = await saveItem(c, { box: { categoryId: kg.id, weightKg: 0.004 } });
    expect(r.status).toBe(400);
  });
});

describe("R7-2 forbidden items are checked when a box is changed", () => {
  it("changing 'what is inside' to a forbidden item gives the warning", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const sh = await shipment(s.id);
    const r = await call(c, "PATCH", `/shipments/${s.id}`, {
      boxes: [{ id: sh.boxes[0].id, description: "Weapons and clothes", declaredValue: 100 }],
    });
    expect(r.status).toBe(200);
    expect((await shipment(s.id)).warnings.join(" ")).toMatch(/forbidden/i);
  });
});

describe("R7-3 public tracking page with a broken code in the address", () => {
  it("shows the page, not a crash (500)", async () => {
    const res = await fetch(`${BASE}/t/%E0%A4%A`, { headers: { "x-forwarded-for": "10.7.3.1" } });
    expect(res.status).toBeLessThan(500);
    // Also other pages and the API
    for (const p of ["/print/%E0%A4%A", "/api/v1/shipments/%E0%A4%A"])
      expect((await fetch(`${BASE}${p}`, { redirect: "manual" })).status, p).toBeLessThan(500);
  });
});

/** Read the small sum and its token from the tracking page. */
function captchaOf(html: string) {
  const q = html.match(/(\d+) \+ (\d+)/);
  const t = html.match(/name="ct" value="([^"]+)"/);
  return q && t ? { answer: String(Number(q[1]) + Number(q[2])), token: t[1] } : null;
}

describe("R7-4 the small sum on the tracking page cannot be used again", () => {
  it("an answer that was already used does not open the page again", async () => {
    const ip = `10.7.4.${Math.floor(Math.random() * 200) + 1}`;
    const get = (code: string, extra = "") =>
      fetch(`${BASE}/t/${code}${extra}`, { headers: { "x-forwarded-for": ip } }).then((r) => r.text());
    for (let i = 0; i < 5; i++) await get(`ZZZ-0000${i}`);
    const first = captchaOf(await get("ZZZ-00010"));
    expect(first).not.toBeNull();
    const ok = await get("ZZZ-00011", `?ct=${encodeURIComponent(first!.token)}&ca=${first!.answer}`);
    expect(ok).toMatch(/can not find this code/);
    // Five more wrong codes: the sum is asked again. The OLD answer must not work again.
    for (let i = 0; i < 5; i++) await get(`ZZZ-0002${i}`);
    const again = await get("ZZZ-00030", `?ct=${encodeURIComponent(first!.token)}&ca=${first!.answer}`);
    expect(again).not.toMatch(/can not find this code/);
    expect(captchaOf(again)).not.toBeNull();
  });

  it("many wrong answers stop the guessing for a while", async () => {
    const ip = `10.7.5.${Math.floor(Math.random() * 200) + 1}`;
    const get = (code: string, extra = "") =>
      fetch(`${BASE}/t/${code}${extra}`, { headers: { "x-forwarded-for": ip } }).then((r) => r.text());
    for (let i = 0; i < 5; i++) await get(`ZZZ-0100${i}`);
    for (let i = 0; i < 5; i++) {
      const c = captchaOf(await get("ZZZ-01010"))!;
      await get("ZZZ-01010", `?ct=${encodeURIComponent(c.token)}&ca=999`);
    }
    // Even the right answer does not help now.
    const c = captchaOf(await get("ZZZ-01010"));
    const html = await get("ZZZ-01010", c ? `?ct=${encodeURIComponent(c.token)}&ca=${c.answer}` : "");
    expect(html).not.toMatch(/can not find this code/);
    expect(html).toMatch(/wait/i);
  });
});

describe("R7-5 reports with a day that does not exist", () => {
  it("give a clear 400, not a crash (500)", async () => {
    const m = await login(PHONES.boleManager);
    for (const type of ["items", "workers", "profit", "money", "not_picked_up", "smart"]) {
      for (const day of ["2026-13-45", "0000-00-00", "2026-02-30"]) {
        const r = await call(m, "GET", `/reports/${type}?from=${day}`);
        expect(r.status, `${type} ${day}`).toBe(400);
      }
    }
  });
});

describe("R7-6 a giant page number", () => {
  it("does not crash the Shipments and Messages lists", async () => {
    const o = await login(PHONES.owner);
    for (const p of ["/shipments", "/messages"]) {
      for (const page of ["1e309", "99999999999999999999", "Infinity"]) {
        const r = await call(o, "GET", `${p}?page=${page}`);
        expect(r.status, `${p} ${page}`).toBeLessThan(500);
      }
    }
  });
});

describe("R7-7 changing something that does not exist (or was just removed)", () => {
  it("gives 404 Not found, not a crash (500)", async () => {
    const o = await login(PHONES.owner);
    for (const p of ["/branches", "/categories", "/payment-types", "/roles", "/users"]) {
      const r = await call(o, "PATCH", `${p}/doesnotexist123`, {});
      expect(r.status, p).toBe(404);
    }
  });
});

// ---------------- Round 8 ----------------
describe("R8-1 a flight batch must go to a real city", () => {
  it("a city that does not exist is refused", async () => {
    const m = await login(PHONES.boleManager);
    const r = await call(m, "POST", "/batches", { toCityId: "doesnotexist123", flightNumber: "ET1" });
    expect(r.status).toBe(400);
  });
});

describe("R8-2 picking a thing that does not exist (city, country)", () => {
  it("gives a clear 400, not a crash (500)", async () => {
    const o = await login(PHONES.owner);
    const sa = await login(PHONES.superAdmin);
    const b = await call(o, "POST", "/branches", {
      name: "R8 Branch",
      cityId: "doesnotexist123",
      address: "Somewhere",
      phone: "0911000000",
    });
    expect(b.status).toBe(400);
    const c = await call(sa, "POST", "/cities", { name: "R8 City", code: "RQZ", countryId: "doesnotexist123" });
    expect(c.status).toBe(400);
  });
});

describe("R8-4 cancel and take payment at the same moment", () => {
  it("money taken for a cancelled item always gets a refund question for the owner", async () => {
    const { payType } = await import("./helpers");
    const c = await login(PHONES.boleCounter);
    const m = await login(PHONES.boleManager);
    const cash = await payType("Cash");
    for (let i = 0; i < 10; i++) {
      const s = await mustSave(c, { payer: "RECEIVER" });
      await Promise.all([
        call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "same moment" }),
        call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: cash.id }),
      ]);
      const sh = await shipment(s.id);
      const paid = sh.payments.reduce((t: number, p: { amount: number }) => t + p.amount, 0);
      if (sh.status === "CANCELLED" && paid > 0)
        expect(
          sh.requests.some((r: { type: string }) => r.type === "REFUND"),
          sh.code,
        ).toBe(true);
    }
  });
});

describe("R8-5 a driver cannot open receipts", () => {
  it("the receipt page (names, phones, money) is closed to a driver of the same branch", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const d = await login(PHONES.boleDriver);
    const r = await fetch(`${BASE}/print/${s.id}`, { headers: { cookie: `cms_session=${d}` }, redirect: "manual" });
    const html = await r.text();
    expect(html).not.toContain("Test Sender");
    // Control: the counter worker can open it.
    const ok = await fetch(`${BASE}/print/${s.id}`, { headers: { cookie: `cms_session=${c}` }, redirect: "manual" });
    expect(await ok.text()).toContain("Test Sender");
  });
});

describe("R8-6 two branches or payment types with the same name", () => {
  it("are refused (they would be mixed up in lists and in the money check)", async () => {
    const { branch } = await import("./helpers");
    const o = await login(PHONES.owner);
    const bole = await branch("Bole");
    expect(
      (await call(o, "POST", "/branches", { name: "bole", cityId: bole.cityId, address: "x", phone: "0911000000" }))
        .status,
    ).toBe(400);
    expect((await call(o, "POST", "/payment-types", { name: "cash", kind: "CASH" })).status).toBe(400);
    expect((await call(o, "POST", "/branches", { name: "B".repeat(500), cityId: bole.cityId })).status).toBe(400);
  });
});

describe("R8-7 a country time zone must be real", () => {
  it("a wrong time zone is refused (it would break every date of that country)", async () => {
    const sa = await login(PHONES.superAdmin);
    const list = (await call(sa, "GET", "/countries")).data;
    const country = (list.countries ?? list)[0];
    const r = await call(sa, "PATCH", `/countries/${country.id}`, { timeZone: "Africa/Nowhere" });
    expect(r.status).toBe(400);
  });
});

// ---------------- Round 9 ----------------
describe("R9-2 unlock and 'log out everywhere' follow the same wall as passwords", () => {
  it("a branch 'worker admin' with these rights cannot unlock or log out a stronger account", async () => {
    const { branch, randomPhone } = await import("./helpers");
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const roles = (await call(sa, "GET", "/roles")).data.roles;
    const mgrRole = roles.find((r: { key: string }) => r.key === "branch_manager");
    const adminRole = await call(sa, "POST", "/roles", {
      name: `Unlock admin ${Date.now()}`,
      description: "test",
      permissions: ["users.view", "users.unlock", "users.logoutAll"],
      allBranches: false,
    });
    const admin = await call(sa, "POST", "/users", {
      name: "Unlock Admin",
      phone: randomPhone(),
      password: "demo1234",
      roleId: adminRole.data.role.id,
      branchId: bole.id,
    });
    const mgr = await call(sa, "POST", "/users", {
      name: "Third Manager",
      phone: randomPhone(),
      password: "demo1234",
      roleId: mgrRole.id,
      branchId: bole.id,
    });
    const t = await login(admin.data.user.phone);
    expect((await call(t, "POST", `/users/${mgr.data.user.id}/unlock`)).status).toBe(403);
    expect((await call(t, "POST", `/users/${mgr.data.user.id}/logout-all`)).status).toBe(403);
    // The owner cannot do it to the super admin either.
    const o = await login(PHONES.owner);
    const saUser = (await call(sa, "GET", "/auth/me")).data.user;
    expect((await call(o, "POST", `/users/${saUser.id}/logout-all`)).status).toBe(403);
  });
});

// ---------------- Round 10 ----------------
describe("R10-1 money check confirmed by two clicks at the same moment", () => {
  it("is confirmed once: one log and one difference alert", async () => {
    const { testDb } = await import("./db");
    const m = await login(PHONES.piassaManager);
    await mustSave(await login(PHONES.piassaCounter));
    const g = (await call(m, "GET", "/money-check")).data;
    await testDb.moneyCheck.deleteMany({ where: { branchId: g.branch.id, dayKey: g.day } });
    const logsBefore = await testDb.activityLog.count({
      where: { action: "moneycheck.confirm", branchId: g.branch.id },
    }); // the log can never be deleted
    const g2 = (await call(m, "GET", "/money-check")).data;
    await call(m, "PUT", "/money-check", {
      day: g2.day,
      lines: g2.lines.map((l: { userId: string; paymentTypeId: string; currency: string; expected: number }) => ({
        userId: l.userId,
        paymentTypeId: l.paymentTypeId,
        currency: l.currency,
        counted: l.expected + 5,
      })),
    });
    const rs = await Promise.all([1, 2, 3].map(() => call(m, "POST", "/money-check/confirm", { day: g2.day })));
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await testDb.activityLog.count({ where: { action: "moneycheck.confirm", branchId: g.branch.id } })).toBe(
      logsBefore + 1,
    );
  });
});

describe("R10-2 the same new thing saved 3 times at the same moment (fast clicks)", () => {
  it("is saved once; the other clicks get a clear answer, not a crash (500)", async () => {
    const { branch, randomPhone } = await import("./helpers");
    const o = await login(PHONES.owner);
    const sa = await login(PHONES.superAdmin);
    const bole = await branch("Bole");
    const roles = (await call(sa, "GET", "/roles")).data.roles;
    const counterRole =
      roles.find((r: { key: string }) => r.key === "counter_clerk") ??
      roles.find((r: { name: string }) => /counter/i.test(r.name));
    const t = Date.now();
    const sets: [string, string, unknown][] = [
      [
        "/users",
        o,
        { name: "Twin Worker", phone: randomPhone(), password: "demo12345", roleId: counterRole.id, branchId: bole.id },
      ],
      ["/categories", o, { name: `Twin cat ${t}`, mode: "ITEM" }],
      ["/roles", sa, { name: `Twin role ${t}`, permissions: [] }],
      ["/branches", o, { name: `Twin ${t}`, cityId: bole.cityId }],
      ["/payment-types", o, { name: `Twin ${t}`, kind: "CASH" }],
    ].map(([p, tok, b]) => [p as string, tok as string, b]);
    for (const [p, tok, b] of sets) {
      const rs = await Promise.all([1, 2, 3].map(() => call(tok, "POST", p, b)));
      expect(
        rs.filter((r) => r.status === 200),
        p,
      ).toHaveLength(1);
      for (const r of rs) expect(r.status, p).toBeLessThan(500);
    }
  });
});

// ---------------- Round 11 ----------------
describe("R11-1 a city that is turned off", () => {
  it("takes no new items (before, turning a city off changed nothing)", async () => {
    const { branch, saveItem } = await import("./helpers");
    const sa = await login(PHONES.superAdmin);
    const bahir = await branch("Bahir Dar Center");
    expect((await call(sa, "PATCH", `/cities/${bahir.cityId}`, { active: false })).status).toBe(200);
    try {
      const r = await saveItem(await login(PHONES.boleCounter), { to: "Bahir Dar Center" });
      expect(r.status).toBe(400);
    } finally {
      await call(sa, "PATCH", `/cities/${bahir.cityId}`, { active: true });
    }
  });
});

describe("R11-2 changing my own password", () => {
  it("logs out my other phones and computers, but not this one", async () => {
    const { randomPhone, branch } = await import("./helpers");
    const sa = await login(PHONES.superAdmin);
    const roles = (await call(sa, "GET", "/roles")).data.roles;
    const counterRole =
      roles.find((r: { key: string }) => r.key === "counter_clerk") ??
      roles.find((r: { name: string }) => /counter/i.test(r.name));
    const phone = randomPhone();
    await call(sa, "POST", "/users", {
      name: "Pass Changer",
      phone,
      password: "demo12345",
      roleId: counterRole.id,
      branchId: (await branch("Bole")).id,
    });
    const a = (await call(null, "POST", "/auth/login", { phone, password: "demo12345" })).data.token;
    const b = (await call(null, "POST", "/auth/login", { phone, password: "demo12345" })).data.token;
    expect((await call(a, "POST", "/auth/password", { current: "demo12345", password: "newpass123" })).status).toBe(
      200,
    );
    expect((await call(a, "GET", "/auth/me")).status).toBe(200);
    expect((await call(b, "GET", "/auth/me")).status).toBe(401);
  });
});

// ---------------- Round 12 ----------------
describe("R12-1 copying prices to a route inside one city", () => {
  it("is refused, like typing prices for it", async () => {
    const { branch } = await import("./helpers");
    const o = await login(PHONES.owner);
    const add = (await branch("Bole")).cityId,
      dir = (await branch("Dire Dawa Center")).cityId;
    const r = await call(o, "POST", "/prices/copy", { fromCityId: add, toCityId: add, sourceFrom: add, sourceTo: dir });
    expect(r.status).toBe(400);
  });
});

// ---------------- Money rules decided on 16 Dec 2026 ----------------
describe("RULE-1 a refund comes out of the branch that took the money", () => {
  it("the pickup branch in another country asks; the money goes back from the sending branch, in its money", async () => {
    const { branch } = await import("./helpers");
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { to: "Mogadishu KM4" }); // sender pays in ETB at Bole
    const km4Manager = await login("+252610000010");
    const ask = await call(km4Manager, "POST", "/requests", {
      type: "REFUND",
      shipmentId: s.id,
      reason: "Customer asked",
    });
    expect(ask.status).toBe(200);
    const o = await login(PHONES.owner);
    expect((await call(o, "POST", `/requests/${ask.data.request.id}`, { answer: "YES" })).status).toBe(200);
    const back = (await shipment(s.id)).payments.find((p) => p.amount < 0);
    expect(back?.branchId).toBe((await branch("Bole")).id);
    expect(back?.currency).toBe("ETB");
  });
});

describe("RULE-2 a branch takes money only in its own country's money", () => {
  it("a 'receiver pays' item to Somalia (USD) is paid in Mogadishu, not at the sending branch", async () => {
    const { payType } = await import("./helpers");
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { to: "Mogadishu KM4", payer: "RECEIVER", extra: { currency: "USD" } });
    const cash = await payType("Cash");
    expect((await call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: cash.id })).status).toBe(400);
    const mq = await login(PHONES.mogadishuCounter);
    expect((await call(mq, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: cash.id })).status).toBe(200);
  });
});

// ---------------- Round 14 (days and times) ----------------
describe("R14-1 the date filter on Shipments uses the local day (Addis), not the UTC day", () => {
  it("an item saved at 01:00 Addis time shows on that day, not the day before", async () => {
    const { testDb } = await import("./db");
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    await testDb.shipment.update({ where: { id: s.id }, data: { createdAt: new Date("2026-11-20T01:00:00+03:00") } });
    const on20 = await call(c, "GET", `/shipments?from=2026-11-20&to=2026-11-20&q=${s.code}`);
    expect(on20.data.shipments.map((x: { id: string }) => x.id)).toContain(s.id);
    const on19 = await call(c, "GET", `/shipments?from=2026-11-19&to=2026-11-19&q=${s.code}`);
    expect(on19.data.shipments.map((x: { id: string }) => x.id)).not.toContain(s.id);
  });
});

// ---------------- Round 15 (background jobs) ----------------
describe("R15-1 the 'not picked up' job running twice at the same moment", () => {
  it("asks the owner only once about an item", async () => {
    const { testDb } = await import("./db");
    const { readyItem } = await import("./helpers");
    process.env.DATABASE_URL ??=
      process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/cargoms_test";
    const { markNotPickedUp } = await import("../../src/modules/pickup-jobs");
    const s = await readyItem();
    await testDb.shipment.update({ where: { id: s.id }, data: { readyAt: new Date(Date.now() - 400 * 864e5) } });
    await Promise.all([markNotPickedUp(), markNotPickedUp(), markNotPickedUp()]);
    expect(await testDb.ownerRequest.count({ where: { shipmentId: s.id, type: "NOT_PICKED_UP" } })).toBe(1);
  });
});

describe("R19-1 report PDF with an Amharic branch name", () => {
  it("the downloaded PDF has a font with Amharic letters", async () => {
    const o = await login(PHONES.owner);
    const list = (await call(o, "GET", "/branches")).data;
    const first = (list.branches ?? list)[0];
    const b = await call(o, "POST", "/branches", {
      name: `ቦሌ ቅርንጫፍ ${Date.now() % 100000}`,
      cityId: first.cityId,
      address: "ቦሌ",
      phone: "0911000000",
    });
    expect(b.status).toBe(200);
    const id = b.data.branch?.id ?? b.data.id;
    const res = await fetch(`${BASE}/api/v1/reports/money?format=pdf&branchId=${id}`, {
      headers: { authorization: `Bearer ${o}` },
    });
    expect(res.status).toBe(200);
    const pdf = Buffer.from(await res.arrayBuffer()).toString("latin1");
    expect(pdf.startsWith("%PDF")).toBe(true);
    expect(/NotoSansEthiopic/.test(pdf)).toBe(true);
  });
});

describe("R20 settings and features: odd names and very long texts", () => {
  it("R20-2 a feature name like 'constructor' is 'Unknown feature', not a crash", async () => {
    const sa = await login(PHONES.superAdmin);
    for (const key of ["constructor", "toString", "__proto__"]) {
      const r = await call(sa, "POST", "/features", { key, enabled: false });
      expect(r.status, key).toBe(404);
    }
  });
  it("R20-3 a message text of 10,000 letters is refused (each SMS would cost many SMS)", async () => {
    const o = await login(PHONES.owner);
    const s = (await call(o, "GET", "/settings")).data;
    const texts = s.settings?.messageTexts ?? s.messageTexts;
    const r = await call(o, "PATCH", "/settings", {
      messageTexts: { ...texts, ready: "Your item {code} is ready. " + "x".repeat(10_000) },
    });
    expect(r.status).toBe(400);
    expect(
      (await call(o, "PATCH", "/settings", { forbiddenItems: Array.from({ length: 500 }, (_, i) => `thing ${i}`) }))
        .status,
    ).toBe(400);
    expect((await call(o, "PATCH", "/settings", { forbiddenItems: ["y".repeat(500)] })).status).toBe(400);
  });
});

describe("R22-1 upload with an odd folder name", () => {
  it("folder 'constructor' or '__proto__' gets 'Bad folder', not a crash", async () => {
    const c = await login(PHONES.boleCounter);
    for (const f of ["constructor", "__proto__", "toString"]) {
      const fd = new FormData();
      fd.append("file", new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])], { type: "image/jpeg" }), "a.jpg");
      const r = await fetch(`${BASE}/api/v1/uploads?folder=${f}`, {
        method: "POST",
        headers: { authorization: `Bearer ${c}` },
        body: fd,
      });
      expect(r.status, f).toBe(400);
    }
  });
});
