// Screens fixed in the third night scan (see docs/DECISIONS.md).
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { testDb } from "../api/db";
import { PHONES, branch, call, login, mustSave, payType } from "../api/helpers";
import { dayKey } from "../../src/lib/dates";

test("money check: two managers count the same day, and nobody loses a number", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.piassaCounter));
  const piassa = await branch("Piassa");
  // A day of long ago, so other tests are not in it.
  const day = dayKey(new Date("2024-04-02T12:00:00Z"), "Africa/Addis_Ababa");
  const where = { branchId: piassa.id, dayKey: day };
  const worker = await testDb.user.findFirstOrThrow({ where: { phone: PHONES.owner } });
  await testDb.payment.deleteMany({ where });
  await testDb.moneyCheck.deleteMany({ where });
  const line = async (type: string, amount: number) => {
    const l = { userId: worker.id, currency: "ETB", paymentTypeId: (await payType(type)).id };
    await testDb.payment.create({ data: { ...where, ...l, shipmentId: s.id, userName: "Worker Two", amount } });
    return l;
  };
  await line("Cash", 100);
  const bank = await line("Bank transfer (CBE)", 200);
  try {
    const p = await loginAs(browser, "0911000013");
    await p.goto(`/money-check?day=${day}`);
    const box = (type: string) => p.getByRole("textbox", { name: `Worker Two, ${type}, ETB` });
    await box("Cash").fill("100");
    // The owner counts the bank money of the same day at this moment.
    const saved = await call(await login(PHONES.owner), "PUT", "/money-check", {
      branchId: piassa.id,
      day,
      lines: [{ ...bank, counted: 150 }],
    });
    expect(saved.status).toBe(200);
    await p.getByRole("button", { name: "Save (not confirmed)" }).click();
    await expect(box("Bank transfer (CBE)")).toHaveValue("150");
    await expect(box("Cash")).toHaveValue("100");
    // One more change after the page has loaded: Confirm does not lock a number that this manager never saw.
    await call(await login(PHONES.owner), "PUT", "/money-check", {
      branchId: piassa.id,
      day,
      lines: [{ ...bank, counted: 200 }],
    });
    await p.getByRole("button", { name: "Confirm branch total" }).click();
    await p.getByRole("button", { name: "Yes, confirm" }).click();
    await expect(p.getByText("Someone else changed the counted money")).toBeVisible();
    await expect(box("Bank transfer (CBE)")).toHaveValue("200");
    await p.getByRole("button", { name: "Confirm branch total" }).click();
    await p.getByRole("button", { name: "Yes, confirm" }).click();
    await expect(p.getByText("Confirmed. The day is locked.")).toBeVisible();
  } finally {
    await testDb.payment.deleteMany({ where });
    await testDb.moneyCheck.deleteMany({ where });
  }
});

test("Settings: a big logo without a background keeps it (it did become black)", async ({ browser }) => {
  const p = await loginAs(browser, "0911000001");
  await p.goto("/settings");
  await expect(p.getByText("Company name")).toBeVisible();
  // A picture of more than 300 KB: colored dots, and an empty corner.
  const data = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 700;
    const g = c.getContext("2d")!;
    for (let x = 100; x < 700; x += 2)
      for (let y = 100; y < 700; y += 2) {
        g.fillStyle = `#${Math.floor(Math.random() * 0xffffff)
          .toString(16)
          .padStart(6, "0")}`;
        g.fillRect(x, y, 2, 2);
      }
    return c.toDataURL("image/png").split(",")[1];
  });
  const file = Buffer.from(data, "base64");
  expect(file.length).toBeGreaterThan(300_000);
  await p.locator("input[type=file]").first().setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: file });
  const logo = p.getByTestId("brand-preview").locator("img");
  await expect(logo).toBeVisible();
  const corner = await logo.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 10;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, 10, 10, 0, 0, 10, 10);
    return g.getImageData(5, 5, 1, 1).data[3]; // 0 = nothing there, 255 = a color
  });
  expect(corner).toBe(0);
});
