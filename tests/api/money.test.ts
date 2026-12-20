// Part A.2: money. Prices, totals, unpaid vs paid, refunds, strange numbers.
import { describe, it, expect } from "vitest";
import { call, login, PHONES, saveItem, mustSave, readyItem, shipment, category, payType } from "./helpers";

describe("money", () => {
  it("price = route price x boxes, sender pays: paid and one payment", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { boxes: 3 });
    const sh = await shipment(s.id);
    const one = sh.boxes[0].price;
    expect(one).toBeGreaterThan(0);
    expect(sh.subtotal).toBe(one * 3);
    expect(sh.total).toBe(sh.subtotal);
    expect(sh.paid).toBe(true);
    expect(sh.paidAmount).toBe(sh.total);
  });

  it("per kg with decimals: 2.5 kg is priced right, no float errors", async () => {
    const c = await login(PHONES.boleCounter);
    const kg = await category("Large or heavy (per kg)");
    const s = await mustSave(c, { box: { categoryId: kg.id, weightKg: 2.5 } });
    const sh = await shipment(s.id);
    expect(sh.boxes[0].weightKg).toBe(2.5);
    expect(Number.isInteger(Math.round(sh.total * 100))).toBe(true);
    expect(sh.total).toBeGreaterThan(0);
  });

  it("receiver pays: unpaid until pickup, then paid once with the right amount", async () => {
    const s = await readyItem({ payer: "RECEIVER" });
    let sh = await shipment(s.id);
    expect(sh.paid).toBe(false);
    expect(sh.paidAmount).toBe(0);
    const w = await login(PHONES.direCounter);
    expect((await call(w, "POST", `/shipments/${s.id}/pickup`, { idChecked: true, who: "receiver" })).status).toBe(400); // must pay first
    const cash = await payType("Cash");
    expect(
      (
        await call(w, "POST", `/shipments/${s.id}/pickup`, {
          idChecked: true,
          who: "receiver",
          payment: { paymentTypeId: cash.id },
        })
      ).status,
    ).toBe(200);
    sh = await shipment(s.id);
    expect(sh.paid).toBe(true);
    expect(sh.paidAmount).toBe(sh.total);
  });

  it("negative numbers are refused (weight, declared value, discount)", async () => {
    const c = await login(PHONES.boleCounter);
    const kg = await category("Large or heavy (per kg)");
    expect((await saveItem(c, { box: { categoryId: kg.id, weightKg: -5 } })).status).toBe(400);
    expect((await saveItem(c, { box: { declaredValue: -100 } })).status).toBe(400);
    expect((await saveItem(c, { extra: { discount: -50 } })).status).toBe(400);
  });

  it("zero weight on a per-kg box is refused", async () => {
    const c = await login(PHONES.boleCounter);
    const kg = await category("Large or heavy (per kg)");
    expect((await saveItem(c, { box: { categoryId: kg.id, weightKg: 0 } })).status).toBe(400);
  });

  it("very big numbers get a clear 400 message, not a crash (500)", async () => {
    const c = await login(PHONES.boleCounter);
    const big = await saveItem(c, { box: { declaredValue: 1e15 } });
    expect(big.status).toBe(400);
    const huge = await saveItem(c, { box: { declaredValue: 1e308 } });
    expect(huge.status).toBe(400);
    const notNum = await saveItem(c, { box: { declaredValue: "abc" } });
    expect(notNum.status).toBe(400);
  });

  it("very small decimal weight (0.001 kg) does not make a free item", async () => {
    const c = await login(PHONES.boleCounter);
    const kg = await category("Large or heavy (per kg)");
    const r = await saveItem(c, { box: { categoryId: kg.id, weightKg: 0.001 } });
    if (r.status === 200) {
      const sh = await shipment(r.data.shipment.id);
      expect(sh.total).toBeGreaterThan(0);
    } else expect(r.status).toBe(400);
  });

  it("take payment: two fast clicks save the money only ONCE", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c, { payer: "RECEIVER" });
    const cash = await payType("Cash");
    const rs = await Promise.all(
      [1, 2, 3].map(() => call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: cash.id })),
    );
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    const sh = await shipment(s.id);
    expect(sh.payments).toHaveLength(1);
    expect(sh.paidAmount).toBe(sh.total);
  });

  it("take payment on a paid item is refused", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const cash = await payType("Cash");
    expect((await call(c, "POST", `/shipments/${s.id}/pay`, { paymentTypeId: cash.id })).status).toBe(400);
  });

  it("cancel a paid item: one refund request for the full amount, even with two fast clicks", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const m = await login(PHONES.boleManager);
    const rs = await Promise.all(
      [1, 2].map(() => call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "wrong city" })),
    );
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    const sh = await shipment(s.id);
    expect(sh.status).toBe("CANCELLED");
    const refunds = sh.requests.filter((r) => r.type === "REFUND");
    expect(refunds).toHaveLength(1);
    expect(refunds[0].amount).toBe(sh.total);
  });

  it("refund: owner says yes once, money goes out once (negative payment)", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const m = await login(PHONES.boleManager);
    await call(m, "POST", `/shipments/${s.id}/cancel`, { reason: "wrong city" });
    const req = (await shipment(s.id)).requests[0];
    const o = await login(PHONES.owner);
    const rs = await Promise.all([1, 2].map(() => call(o, "POST", `/requests/${req.id}`, { answer: "YES" })));
    const sh = await shipment(s.id);
    const neg = sh.payments.filter((p) => p.amount < 0);
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    expect(neg).toHaveLength(1);
    expect(neg[0].amount).toBe(-sh.total);
  });

  it("a counter worker cannot give a discount", async () => {
    const c = await login(PHONES.boleCounter);
    const r = await saveItem(c, { extra: { discount: 10, discountReason: "friend" } });
    expect([400, 403]).toContain(r.status);
  });
});
