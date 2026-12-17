// Settings > Branding > Company name: can not be empty, and every page gets the new name.
import { describe, it, expect } from "vitest";
import { call, login, PHONES } from "./helpers";

describe("company name", () => {
  it("an empty name (or only spaces) is refused, and a new name shows on the public pages", async () => {
    const o = await login(PHONES.superAdmin);
    const before = (await call(o, "GET", "/settings")).data.settings.branding;
    try {
      for (const name of ["", "   "]) {
        const r = await call(o, "PATCH", "/settings", { branding: { ...before, name } });
        expect(r.status, JSON.stringify(name)).toBe(400);
        expect(r.data.error).toMatch(/company name/i);
      }
      const r = await call(o, "PATCH", "/settings", { branding: { ...before, name: "Sky Cargo" } });
      expect(r.status).toBe(200);
      expect((await call(null, "GET", "/settings/public")).data.branding.name).toBe("Sky Cargo");
    } finally {
      await call(o, "PATCH", "/settings", { branding: before });
    }
  });
});
