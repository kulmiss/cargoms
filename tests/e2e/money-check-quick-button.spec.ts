// The quick button "Same as should be" in the money check: only for bank money (see docs/DECISIONS.md).
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { testDb } from "../api/db";
import { PHONES, branch, login, mustSave, payType } from "../api/helpers";
import { dayKey } from "../../src/lib/dates";

test("money check: the quick button is only for bank money @phone", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.piassaCounter));
  const piassa = await branch("Piassa");
  const today = dayKey(new Date(), "Africa/Addis_Ababa");
  const worker = await testDb.user.findFirstOrThrow({ where: { phone: PHONES.owner } });
  const who = `Bank Worker ${Date.now() % 100000}`;
  const pay = async (type: string, amount: number) =>
    testDb.payment.create({
      data: {
        shipmentId: s.id,
        branchId: piassa.id,
        userId: worker.id,
        userName: who,
        amount,
        currency: "ETB",
        paymentTypeId: (await payType(type)).id,
        dayKey: today,
      },
    });
  // Another test may have confirmed this day already.
  await testDb.moneyCheck.deleteMany({ where: { branchId: piassa.id, dayKey: today } });
  try {
    await pay("Cash", 10);
    await pay("telebirr", 20);
    await pay("Bank transfer (CBE)", 1234.5);
    const p = await loginAs(browser, "0911000013");
    await p.goto("/money-check");
    const box = (type: string) => p.getByRole("textbox", { name: `${who}, ${type}, ETB` });
    const quick = (type: string) => p.getByRole("button", { name: `Same as should be, ${type}, ${who}` });
    await expect(box("Cash")).toBeVisible();
    await expect(quick("Cash")).toHaveCount(0);
    await expect(quick("telebirr")).toHaveCount(0);

    // An amount that is typed stays: the button is only there for an empty box.
    await box("Bank transfer (CBE)").fill("1000");
    await expect(quick("Bank transfer (CBE)")).toHaveCount(0);
    await box("Bank transfer (CBE)").fill("");

    await quick("Bank transfer (CBE)").click();
    await expect(box("Bank transfer (CBE)")).toHaveValue("1234.5");
    await expect(quick("Bank transfer (CBE)")).toHaveCount(0);
    await expect(box("Cash")).toHaveValue(""); // nothing else is filled in

    // It counts as typed: another day asks first.
    await p.getByLabel("Day", { exact: true }).fill("2026-12-20");
    await expect(p.getByRole("dialog", { name: "Leave without saving?" })).toBeVisible();
    await p.getByRole("button", { name: "No, go back" }).click();

    await p.getByRole("button", { name: "Save (not confirmed)" }).click();
    await expect(p.getByText("Saved. Not confirmed yet.")).toBeVisible();
    await p.reload();
    await expect(box("Bank transfer (CBE)")).toHaveValue("1234.5");
  } finally {
    await testDb.payment.deleteMany({ where: { userName: who } });
    await testDb.moneyCheck.deleteMany({ where: { branchId: piassa.id, dayKey: today } });
  }
});
