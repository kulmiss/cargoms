// Part A.5: WhatsApp / SMS. Twilio is FAKE here (tests/api/fake-twilio.ts).
// When sending fails, the item must still be saved and nothing may crash.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { call, login, PHONES, saveItem, mustSave, shipment, sleep, readyItem } from "./helpers";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(() => startFakeTwilio());
afterAll(() => stopFakeTwilio());

async function settled(id: string) {
  for (let i = 0; i < 40; i++) {
    const sh = await shipment(id);
    if (sh.messages.length && sh.messages.every((m: any) => !["WAITING", "SENDING"].includes(m.status))) return sh;
    await sleep(250);
  }
  return shipment(id);
}

describe("messages", () => {
  it("Twilio works: sender and receiver get a SENT message", async () => {
    fake.mode = "ok";
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const sh = await settled(s.id);
    expect(sh.messages.map((m: any) => m.kind).sort()).toEqual(["SAVED_RECEIVER", "SAVED_SENDER"]);
    expect(sh.messages.every((m: any) => m.status === "SENT")).toBe(true);
  });

  for (const mode of ["fail", "badphone", "down"] as const) {
    it(`Twilio ${mode}: item is still saved, message is FAILED with a reason, app still works`, async () => {
      fake.mode = mode;
      const c = await login(PHONES.boleCounter);
      const r = await saveItem(c);
      expect(r.status).toBe(200);
      const sh = await settled(r.data.shipment.id);
      expect(sh.status).toBe("SAVED");
      expect(sh.messages.length).toBe(2);
      for (const m of sh.messages) {
        expect(m.status).toBe("FAILED");
        expect(m.error).toBeTruthy();
      }
      expect((await call(c, "GET", "/auth/me")).status).toBe(200);
      fake.mode = "ok";
    });
  }

  it("Twilio down at pickup: pickup still works", async () => {
    fake.mode = "ok";
    const s = await readyItem();
    fake.mode = "down";
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver" })).status).toBe(200);
    expect((await shipment(s.id)).status).toBe("PICKED_UP");
    fake.mode = "ok";
  });

  it("resend after a failure works", async () => {
    fake.mode = "down";
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const sh = await settled(s.id);
    fake.mode = "ok";
    const r = await call(c, "POST", `/messages/${sh.messages[0].id}/resend`);
    expect(r.status).toBe(200);
    const after = await settled(s.id);
    expect(after.messages.some((m: any) => m.status === "SENT")).toBe(true);
  });

  it("bad phone numbers are refused with a clear message (no crash)", async () => {
    const c = await login(PHONES.boleCounter);
    for (const phone of ["123", "abcdefghij", "0911", "+999123456789", "09111111111111111", "' OR 1=1 --"]) {
      const r = await saveItem(c, { extra: { sender: { phone, name: "Bad Phone" } } });
      expect(r.status, phone).toBe(400);
      expect(typeof r.data.error).toBe("string");
    }
  });

  it("Twilio status call without a valid signature is refused", async () => {
    const r = await call(null, "POST", "/messages/status", "MessageSid=SM1&MessageStatus=failed", { "content-type": "application/x-www-form-urlencoded" });
    expect(r.status).toBe(403);
  });
});
