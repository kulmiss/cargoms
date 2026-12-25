import { afterAll, describe, expect, it } from "vitest";
import { call, login, PHONES } from "./helpers";

const OFF = { on: false, event: "ramadan", until: "" };

describe("Holiday decorations: only the super admin can change them", () => {
  afterAll(async () => {
    await call(await login(PHONES.superAdmin), "PATCH", "/settings", { decoration: OFF });
  });

  it("starts off", async () => {
    expect((await call(await login(PHONES.superAdmin), "GET", "/settings")).data.settings.decoration).toEqual(OFF);
  });
  it("the owner and a counter worker get a clear no", async () => {
    const r = await call(await login(PHONES.owner), "PATCH", "/settings", { decoration: { ...OFF, on: true } });
    expect(r.status).toBe(403);
    expect(r.data.error).toBe("Only the super admin can change the decorations.");
    const w = await call(await login(PHONES.boleCounter), "PATCH", "/settings", { decoration: { ...OFF, on: true } });
    expect(w.status).toBe(403);
  });
  it("the super admin turns it on and off", async () => {
    const sa = await login(PHONES.superAdmin);
    const on = { on: true, event: "eid_adha", until: "2099-01-03" };
    const r = await call(sa, "PATCH", "/settings", { decoration: on });
    expect(r.status).toBe(200);
    expect(r.data.settings.decoration).toEqual(on);
    expect((await call(sa, "PATCH", "/settings", { decoration: OFF })).data.settings.decoration).toEqual(OFF);
  });
  it("refuses a wrong event, a wrong day and a last day that is over", async () => {
    const sa = await login(PHONES.superAdmin);
    for (const bad of [
      { on: true, event: "party", until: "" },
      { on: true, event: "ramadan", until: "2099-02-31" },
      { on: true, event: "ramadan", until: "2020-01-01" },
    ])
      expect((await call(sa, "PATCH", "/settings", { decoration: bad })).status, JSON.stringify(bad)).toBe(400);
    // Turning it off always works, also when the last day is over.
    const off = { on: false, event: "ramadan", until: "2020-01-01" };
    expect((await call(sa, "PATCH", "/settings", { decoration: off })).status).toBe(200);
  });
});
