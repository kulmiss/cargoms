// Bugs found in the deep bug hunt of 27 Dec 2026 (see docs/DECISIONS.md).
import { createHmac } from "crypto";
import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { BASE, PHONES, branch, call, login, mustSave, randomPhone, sleep } from "./helpers";
import { testDb } from "./db";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";

beforeAll(async () => {
  fake.mode = "ok";
  await startFakeTwilio();
});
afterAll(stopFakeTwilio);

describe("air waybill of a trip", () => {
  const PHOTO = "/api/v1/files/proof/deep-hunt-4.jpg";
  async function trip(awbNumber: string) {
    const s = await mustSave(await login(PHONES.boleCounter));
    const driver = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.boleDriver } });
    const made = await call(await login(PHONES.boleManager), "POST", "/batches", {
      toCityId: (await branch("Dire Dawa Center")).cityId,
      flightNumber: "ET100",
      shipmentIds: [s.id],
      driverOutId: driver.id,
    });
    expect(made.status).toBe(200);
    const id = made.data.batch.id as string;
    await testDb.batch.update({ where: { id }, data: { awbNumber } });
    return id;
  }
  const send = async (id: string, data: object) =>
    call(await login(PHONES.boleDriver), "POST", `/trips/${id}/waybill`, data);
  const now = (id: string) => testDb.batch.findUniqueOrThrow({ where: { id } });

  it("only a new photo: it is saved, and the number and the flight stay as they are", async () => {
    const id = await trip("071-22222222");
    expect((await send(id, { awbPhotoUrl: PHOTO })).status).toBe(200);
    expect(await now(id)).toMatchObject({ awbNumber: "071-22222222", awbPhotoUrl: PHOTO, flightNumber: "ET100" });
  });

  it("only a photo when there is no number yet: the driver is asked for the number", async () => {
    const id = await trip("");
    const r = await send(id, { awbPhotoUrl: PHOTO });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain("waybill number");
    expect((await now(id)).awbPhotoUrl).toBeNull();
  });
});

describe("messages", () => {
  // The old code did this right in almost every try too: the wrong moment is very short. This test guards the rule.
  it("Twilio tells the same thing many times at once: the customer gets ONE SMS", async () => {
    const s = await mustSave(await login(PHONES.boleCounter));
    const to = randomPhone("+2519");
    const sid = `SMdeep${Date.now()}`;
    const m = await testDb.messageLog.create({
      data: {
        to,
        body: "Your item is saved.",
        kind: "DEEP_HUNT",
        status: "SENT",
        channel: "WHATSAPP",
        tries: 1,
        providerId: sid,
        shipmentId: s.id,
      },
    });
    const form = { MessageSid: sid, MessageStatus: "undelivered", ErrorCode: "63016" };
    const url = `${BASE}/api/v1/messages/status`;
    const text = url + Object.entries(form).sort().flat().join("");
    const sign = createHmac("sha1", "test-token").update(text).digest("base64");
    const tell = () =>
      fetch(url, { method: "POST", headers: { "x-twilio-signature": sign }, body: new URLSearchParams(form) });
    fake.calls.length = 0;
    fake.waitMs = 300; // Twilio is slow, so the calls really overlap
    try {
      const all = await Promise.all(Array.from({ length: 6 }, tell));
      for (const r of all) expect(r.status).toBe(200);
      await sleep(1000);
    } finally {
      fake.waitMs = 0;
    }
    expect(fake.calls.filter((c) => c.to.includes(to))).toHaveLength(1);
    expect(await testDb.messageLog.findUniqueOrThrow({ where: { id: m.id } })).toMatchObject({
      status: "SENT",
      channel: "SMS",
    });
  });
});

describe("bad words in an address", () => {
  it("a sort that is a word of JavaScript is refused like every unknown sort", async () => {
    const o = await login(PHONES.owner);
    for (const path of ["/batches", "/alerts", "/damage", "/requests", "/activity"])
      for (const sort of ["constructor", "toString", "__proto__"])
        expect((await call(o, "GET", `${path}?page=1&sort=${sort}`)).status, `${path} ${sort}`).toBe(400);
  });

  it("the small sum on the public tracking page: a word that is there two times does not crash it", async () => {
    // An address of its own, so other tests are not asked for the sum.
    const headers = { "x-forwarded-for": `10.44.${Math.floor(Math.random() * 250)}.${1 + (Date.now() % 250)}` };
    const open = async (path: string) => {
      const r = await fetch(`${BASE}${path}`, { headers });
      return { status: r.status, text: await r.text() };
    };
    let page = await open("/t/ZZZ-00000");
    for (let i = 0; i < 12 && !page.text.includes("Please answer this first"); i++) page = await open("/t/ZZZ-00000");
    expect(page.text).toContain("Please answer this first");
    const twice = await open("/t/ZZZ-00000?ct=a&ct=b&ca=1&ca=2&b=1&b=2");
    expect(twice.status).toBe(200);
    expect(twice.text).toContain("Please answer this first");
  });
});
