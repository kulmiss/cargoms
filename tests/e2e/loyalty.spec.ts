// Loyalty rewards in a real browser: the owner sets it up, the counter sees the count and the discount.
import { test, expect } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";
import { call, login, PHONES, saveItem } from "../api/helpers";

const SHOTS = process.env.LOYALTY_SHOTS; // folder for pictures (only when asked)
const OFF = { on: false, every: 10, levels: [{ name: "Bronze", from: 1, percent: 10, color: "bronze" }] };

test.afterAll(async () => {
  await call(await login(PHONES.owner), "PATCH", "/settings", { loyalty: OFF });
});

test("owner sets up loyalty; the counter sees the count, the discount and the badge", async ({ browser }) => {
  // Start from a known state (other tests may have changed the levels): off, one level.
  expect((await call(await login(PHONES.owner), "PATCH", "/settings", { loyalty: OFF })).status).toBe(200);
  // 1. The owner turns it on in Settings > Loyalty.
  const owner = await loginAs(browser, "0911000001");
  await owner.goto("/settings");
  await owner.getByRole("tab", { name: "Loyalty", exact: true }).click();
  const sw = owner.getByRole("switch", { name: "Loyalty rewards" });
  if ((await sw.getAttribute("aria-checked")) !== "true") await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await owner.getByRole("spinbutton", { name: /Every how many shipments/ }).fill("3");
  // A crazy discount is not allowed.
  await owner.getByRole("spinbutton", { name: "Level 1: discount %" }).fill("99");
  await expect(owner.getByText(/the discount must be a whole number from 1% to 50%/)).toBeVisible();
  await expect(owner.getByRole("button", { name: "Save loyalty" })).toBeDisabled();
  await owner.getByRole("spinbutton", { name: "Level 1: discount %" }).fill("10");
  await expect(owner.getByText("Every 3rd shipment gets 10% off.").first()).toBeVisible();
  if (SHOTS) await owner.screenshot({ path: `${SHOTS}/1-settings-loyalty.png`, fullPage: true });
  await owner.getByRole("button", { name: "Save loyalty" }).click();
  await expect(owner.getByText("Saved.")).toBeVisible();

  // 2. A customer already sent 2 shipments.
  const c = await login(PHONES.boleCounter);
  const phone = uniquePhone("0916");
  for (let i = 0; i < 2; i++)
    expect(
      (await saveItem(c, { extra: { sender: { phone, name: "Loyal Lula" }, loyalty: { expectPercent: 0 } } })).status,
    ).toBe(200);

  // 3. The counter types the phone: the message, and the price goes down by itself.
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await page.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  await phones.nth(0).fill(phone);
  await phones.nth(0).blur();
  await expect(
    page.getByText("This customer has sent 2 shipments. This is number 3. This customer gets 10% off."),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Full name" }).nth(0)).toHaveValue("Loyal Lula");
  await phones.nth(1).fill(uniquePhone("0917"));
  await page.getByRole("textbox", { name: "Full name" }).nth(1).fill("Browser Receiver");
  await page.getByRole("checkbox", { name: "Other", exact: true }).check();
  await page.getByPlaceholder(/More details/).fill("Coffee");
  await expect(page.getByText("Loyalty (10% off)")).toBeVisible();
  // A counter worker cannot remove it (no right).
  await expect(page.getByRole("checkbox", { name: /Remove the loyalty discount/ })).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-counter-discount-ready.png`, fullPage: true });
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.getByRole("link", { name: "Open this shipment" }).click();
  await expect(page.getByText(/Loyalty \(10% off, shipment 3 of this sender\)/)).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-shipment-page.png`, fullPage: true });

  // 4. Next shipment: not ready yet, the worker sees how many more.
  await page.goto("/shipments/new");
  await page
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .fill(phone);
  await page
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .blur();
  await expect(page.getByText("This customer has sent 3 shipments. This is number 4.")).toBeVisible();
  await expect(page.getByText("After this one, 2 more shipments to get 10% off.")).toBeVisible();
  await expect(page.getByText("Loyalty (10% off)")).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/4-counter-not-yet.png`, fullPage: true });

  // 5. The customers list shows the badge.
  await owner.goto(`/customers`);
  await owner.getByPlaceholder("Search by phone or name").fill(phone.slice(1));
  const row = owner.getByRole("row").filter({ hasText: phone.slice(1) });
  await expect(row.getByTitle("Bronze level, 3 shipments sent")).toBeVisible(); // the quiet badge by the name
  await expect(row.getByText("3 counted · Bronze")).toHaveCount(0); // the count column is hidden while loyalty is on, so the number is not shown twice
  await expect(owner.getByRole("row").filter({ hasText: "Loyal Lula" })).toHaveCount(1);
  if (SHOTS) await owner.screenshot({ path: `${SHOTS}/5-customers-badge.png`, fullPage: true });
});

test("manager removes the discount with a reason; the save stops if the discount changed", async ({ browser }) => {
  const o = await login(PHONES.owner);
  expect(
    (
      await call(o, "PATCH", "/settings", {
        loyalty: { on: true, every: 3, levels: [{ name: "Gold", from: 1, percent: 20, color: "gold" }] },
      })
    ).status,
  ).toBe(200);
  const c = await login(PHONES.boleCounter);
  const phone = uniquePhone("0918");
  for (let i = 0; i < 2; i++)
    expect(
      (await saveItem(c, { extra: { sender: { phone, name: "Remove Me" }, loyalty: { expectPercent: 0 } } })).status,
    ).toBe(200);

  const m = await loginAs(browser, "0911000010");
  await m.goto("/shipments/new");
  await m.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await m
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = m.getByRole("textbox", { name: /^Phone/ });
  await phones.nth(0).fill(phone);
  await phones.nth(0).blur();
  await expect(m.getByText(/This customer gets 20% off/)).toBeVisible();
  await m.getByRole("checkbox", { name: /Remove the loyalty discount/ }).check();
  await expect(m.getByText("Loyalty (20% off)")).toHaveCount(0);
  await m.getByRole("textbox", { name: "Why do you remove it?" }).fill("Company staff");
  await phones.nth(1).fill(uniquePhone("0919"));
  await m.getByRole("textbox", { name: "Full name" }).nth(1).fill("Receiver");
  await m.getByRole("checkbox", { name: "Other", exact: true }).check();
  await m.getByPlaceholder(/More details/).fill("Books");
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/6-manager-removes.png`, fullPage: true });
  await m.getByRole("button", { name: "Save shipment" }).click();
  await expect(m.getByRole("heading", { name: "Shipment saved" })).toBeVisible();

  // The next one gets it. Another branch saves first (at the same moment): the screen price is old -> clear message.
  await m.getByRole("button", { name: /New shipment/ }).click();
  await expect(m.getByRole("textbox", { name: /^Phone/ }).nth(0)).toBeFocused(); // the form puts the cursor here
  await m
    .getByRole("textbox", { name: /^Phone/ })
    .nth(1)
    .fill(uniquePhone("0919"));
  await m.getByRole("textbox", { name: "Full name" }).nth(1).fill("Receiver");
  await m.getByRole("checkbox", { name: "Other", exact: true }).check();
  await m.getByPlaceholder(/More details/).fill("Books");
  await expect(m.getByPlaceholder(/More details/), "box text is kept").toHaveValue("Books");
  await m
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .fill(phone);
  await expect(m.getByPlaceholder(/More details/), "box text is kept after the phone").toHaveValue("Books");
  await m
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .blur();
  await expect(m.getByText(/This is number 4. This customer gets 20% off/)).toBeVisible();
  await expect(m.getByPlaceholder(/More details/), "box text is kept after the lookup").toHaveValue("Books");
  expect(
    (await saveItem(c, { extra: { sender: { phone, name: "Remove Me" }, loyalty: { expectPercent: 20 } } })).status,
  ).toBe(200);
  // Check the form is still full before Save (so a failure here says which field is empty).
  await expect(m.getByRole("textbox", { name: /^Phone/ }).nth(0)).toHaveValue(phone);
  await expect(m.getByPlaceholder(/More details/)).toHaveValue("Books");
  await m.getByRole("button", { name: "Save shipment" }).click();
  await expect(m.getByText(/changed\. Please check the price and save again/)).toBeVisible();
  // The new numbers are loaded: number 4, no discount. Save again works.
  await expect(m.getByText("This customer has sent 4 shipments. This is number 5.")).toBeVisible();
  await m.getByRole("button", { name: "Save shipment" }).click();
  await expect(m.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
});

test("demo customer (counted by the demo seed) shows at the counter for the super admin; when off, only a note", async ({
  browser,
}) => {
  const o = await login(PHONES.owner);
  expect(
    (
      await call(o, "PATCH", "/settings", {
        loyalty: { on: true, every: 10, levels: [{ name: "Bronze", from: 1, percent: 10, color: "bronze" }] },
      })
    ).status,
  ).toBe(200);
  // A demo sender with a loyalty count, and their phone as typed at the counter (0 + 9 numbers).
  const top = (await call(o, "GET", "/customers?sort=loyalty&order=desc&take=1")).data.customers[0];
  expect(top.loyalty.count).toBeGreaterThan(0);
  const typed = "0" + top.phone.slice(-9);
  const sa = await loginAs(browser, "0900000000");
  await sa.goto("/shipments/new");
  await sa
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .fill(typed);
  await sa
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .blur();
  await expect(
    sa.getByText(
      `This customer has sent ${top.loyalty.count} shipment${top.loyalty.count === 1 ? "" : "s"}. This is number ${top.loyalty.count + 1}.`,
    ),
  ).toBeVisible();

  // Off: no loyalty box, no badge; a person who can change settings sees where to turn it on.
  expect((await call(o, "PATCH", "/settings", { loyalty: OFF })).status).toBe(200);
  await sa.goto("/shipments/new");
  await sa
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .fill(typed);
  await sa
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .blur();
  await expect(sa.getByText("Loyalty rewards are off. To use them, turn them on in Settings, Loyalty.")).toBeVisible();
  await expect(sa.getByText(/This customer has sent/)).toHaveCount(0);
  const counter = await loginAs(browser, "0911000011");
  await counter.goto("/shipments/new");
  await counter
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .fill(typed);
  await counter
    .getByRole("textbox", { name: /^Phone/ })
    .nth(0)
    .blur();
  await expect(counter.getByText(/Loyalty rewards are off/)).toHaveCount(0); // counter workers are not told
  await sa.goto("/customers");
  await sa.getByPlaceholder("Search by phone or name").fill(top.phone.slice(-9));
  const row = sa.getByRole("row").filter({ hasText: top.phone.slice(-9) });
  await expect(row.getByText(`${top.loyalty.count} counted`)).toBeVisible();
  await expect(row.locator("span.rounded-full")).toHaveCount(0); // no star badge while off
});
