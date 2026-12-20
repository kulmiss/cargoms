// Part A.6: forms. Empty fields, very long text, strange letters, bad JSON.
import { describe, it, expect } from "vitest";
import { call, login, PHONES, saveItem, mustSave, shipment } from "./helpers";

describe("forms", () => {
  it("empty body, bad JSON and empty fields get a clear 400 (never 500)", async () => {
    const c = await login(PHONES.boleCounter);
    for (const body of ["", "{", "null", "[]", "{}"]) {
      const r = await call(c, "POST", "/shipments", body);
      expect(r.status, body).toBe(400);
      expect(typeof r.data.error).toBe("string");
    }
    const empty = await saveItem(c, { extra: { sender: { phone: "", name: "" } } });
    expect(empty.status).toBe(400);
    const noBoxes = await saveItem(c, { extra: { boxes: [] } });
    expect(noBoxes.status).toBe(400);
    expect(noBoxes.data.error).toMatch(/box/i);
    const spaces = await saveItem(c, { extra: { receiver: { phone: "0911223344", name: "    " } } });
    expect(spaces.status).toBe(400);
  });

  it("very long text is refused with a clear message (names, box text)", async () => {
    const c = await login(PHONES.boleCounter);
    const long = "A".repeat(5000);
    const n = await saveItem(c, { extra: { sender: { phone: "0911223344", name: long } } });
    expect(n.status).toBe(400);
    const d = await saveItem(c, { box: { description: long } });
    expect(d.status).toBe(400);
    const note = await saveItem(c, { extra: { note: long } });
    expect(note.status).toBe(400);
  });

  it("too many boxes is refused", async () => {
    const c = await login(PHONES.boleCounter);
    expect((await saveItem(c, { boxes: 51 })).status).toBe(400);
  });

  it("strange letters are kept exactly (Amharic, Arabic, Somali, emoji, quotes)", async () => {
    const c = await login(PHONES.boleCounter);
    const name = `አበበ ከበደ عبدي "O'Neil" 😀 <b>`;
    const desc = "ልብስ & ጫማ; ملابس — 100% \\ / ` ${x}";
    const s = await mustSave(c, {
      extra: { sender: { phone: "0911" + String(Date.now()).slice(-6), name } },
      box: { description: desc },
    });
    const sh = await shipment(s.id);
    expect(sh.sender.name).toBe(name);
    expect(sh.boxes[0].description).toBe(desc);
  });

  it("fields of the wrong type get 400", async () => {
    const c = await login(PHONES.boleCounter);
    expect((await saveItem(c, { extra: { boxes: "many" } })).status).toBe(400);
    expect((await saveItem(c, { extra: { payer: "BOTH" } })).status).toBe(400);
    expect((await saveItem(c, { extra: { destBranchId: { not: "x" } } })).status).toBe(400);
    expect((await saveItem(c, { extra: { destBranchId: "does-not-exist" } })).status).toBe(400);
  });

  it("login form: empty and strange input get 400/401, never 500", async () => {
    for (const body of [
      {},
      { phone: "", password: "" },
      { phone: "<script>", password: "x" },
      { phone: "0".repeat(5000), password: "x" },
      { phone: ["a"], password: 1 },
    ]) {
      const r = await call(null, "POST", "/auth/login", body);
      expect([400, 401]).toContain(r.status);
    }
  });
});
