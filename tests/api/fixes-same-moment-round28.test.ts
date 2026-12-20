// Bug fixes from round 28 (20 Dec 2026): things that happen at the same moment.
// Each test failed BEFORE its fix. The code in each test name (like R28-1) is the bug-hunt round and bug number.
import { describe, it, expect } from "vitest";
import { randomInt } from "crypto";
import { BASE, call, login, PHONES, saveItem, mustSave, payType, branch, randomPhone } from "./helpers";
import { testDb } from "./db";

describe("R28-1 two people send to each other at the same moment", () => {
  it("every save works (no database deadlock, no error)", async () => {
    const [a, b] = [randomPhone(), randomPhone()];
    const c = await login(PHONES.boleCounter),
      m = await login(PHONES.boleManager);
    await branch("Dire Dawa Center"); // load the form data once, before the saves at the same moment
    const res = await Promise.all(
      Array.from({ length: 16 }, (_, i) =>
        saveItem(i % 2 ? c : m, {
          extra:
            i % 2
              ? { sender: { phone: a, name: "Abebe A" }, receiver: { phone: b, name: "Bekele B" } }
              : { sender: { phone: b, name: "Bekele B" }, receiver: { phone: a, name: "Abebe A" } },
        }),
      ),
    );
    expect(res.map((r) => r.status)).toEqual(res.map(() => 200));
  });
});

describe("R28-2 a payment saved at the same moment as the money check is confirmed", () => {
  it("is not lost: it shows as a late payment", async () => {
    const m = await login(PHONES.boleManager);
    const bole = await branch("Bole");
    // A day long ago with no money, so nothing must be counted before the confirm.
    const day = `2024-${String(randomInt(1, 13)).padStart(2, "0")}-${String(randomInt(1, 29)).padStart(2, "0")}`;
    await testDb.payment.deleteMany({ where: { branchId: bole.id, dayKey: day } });
    await testDb.moneyCheck.deleteMany({ where: { branchId: bole.id, dayKey: day } });
    expect((await call(m, "POST", "/money-check/confirm", { day })).status).toBe(200);
    const check = await testDb.moneyCheck.findUniqueOrThrow({
      where: { branchId_dayKey: { branchId: bole.id, dayKey: day } },
    });
    // The payment was saved a moment BEFORE the confirm time, but after the confirm read the day's money.
    const s = await mustSave(await login(PHONES.boleCounter));
    const cash = await payType("Cash");
    const worker = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.boleCounter } });
    const p = await testDb.payment.create({
      data: {
        shipmentId: s.id,
        branchId: bole.id,
        userId: worker.id,
        userName: worker.name,
        amount: 123,
        currency: "ETB",
        paymentTypeId: cash.id,
        dayKey: day,
        at: new Date(check.confirmedAt!.getTime() - 5),
      },
    });
    const r = await call(m, "GET", `/money-check?day=${day}`);
    expect(r.status).toBe(200);
    expect(r.data.late.map((x: { id: string }) => x.id)).toContain(p.id);
  });
});

describe("R28-6 an item added to a batch at the same moment the batch goes to the airport", () => {
  it("never stays 'In batch' inside a batch that has left", async () => {
    const m = await login(PHONES.boleManager);
    const c = await login(PHONES.boleCounter);
    const dire = await branch("Dire Dawa Center");
    for (let round = 0; round < 6; round++) {
      const [first, late] = [await mustSave(c), await mustSave(c)];
      const b = await call(m, "POST", "/batches", {
        toCityId: dire.cityId,
        flightNumber: "ET28",
        shipmentIds: [first.id],
      });
      expect(b.status).toBe(200);
      const id = b.data.batch.id;
      await Promise.all([
        call(m, "POST", `/batches/${id}/status`, { to: "AT_AIRPORT" }),
        call(m, "POST", `/batches/${id}/items`, { add: [late.id] }),
      ]);
      const batch = await testDb.batch.findUniqueOrThrow({ where: { id } });
      const stuck = await testDb.shipment.count({ where: { batchId: id, status: "IN_BATCH" } });
      expect(batch.status === "AT_BRANCH" || stuck === 0, `round ${round}`).toBe(true);
    }
  });
});

describe("R28-7 an old message that is being sent again right now", () => {
  it("is not taken as 'stuck' and sent a second time", async () => {
    const hourAgo = new Date(Date.now() - 3600_000);
    const m = await testDb.messageLog.create({
      data: {
        kind: "TEST",
        to: "+251911999999",
        body: "Test",
        status: "SENDING", // a retry started a moment ago (the Resend button, or the last minute's run)
        tries: 1,
        createdAt: hourAgo, // but the message was made an hour ago
        sendingAt: new Date(),
      },
    });
    const r = await fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
    expect(r.status).toBe(200);
    const after = await testDb.messageLog.findUniqueOrThrow({ where: { id: m.id } });
    expect(after.status).toBe("SENDING");
    expect(after.tries).toBe(1);
    // A try that started long ago (the app stopped in the middle) is still picked up again.
    await testDb.messageLog.update({ where: { id: m.id }, data: { sendingAt: hourAgo } });
    await fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
    expect((await testDb.messageLog.findUniqueOrThrow({ where: { id: m.id } })).tries).toBe(2);
  });
});
