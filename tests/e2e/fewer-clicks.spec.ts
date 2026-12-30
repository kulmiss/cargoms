// The new quick ways and new pages, clicked in a real browser.
import { test, expect, type Page } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";
import { call, login, PHONES, mustSave, readyItem, shipment } from "../api/helpers";

const pdfPages = async (page: Page) =>
  ((await page.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;

test("print: receipt and stickers together, with no empty page", async ({ browser, browserName }) => {
  // Only Chrome can make a PDF in a test, so only there we count the pages. Firefox and Safari check the rest.
  const canCount = browserName === "chromium";
  const s = await mustSave(await login(PHONES.boleCounter), { boxes: 3 });
  const page = await loginAs(browser, "0911000011");
  const want = {
    "doc=receipt&size=label": 1,
    "doc=stickers&size=label": 3,
    "doc=all&size=label": 4,
    "doc=receipt&size=a4": 1,
    "doc=stickers&size=a4": 1,
    "doc=all&size=a4": 2,
  };
  for (const [q, n] of Object.entries(want)) {
    await page.goto(`/print/${s.id}?${q}`);
    await expect(page.locator(".print-area")).toBeVisible();
    if (canCount) expect(await pdfPages(page), q).toBe(n);
  }
  // The paper is remembered on this computer.
  await page.goto(`/print/${s.id}?doc=all`);
  await page.getByRole("link", { name: "A4 paper" }).click();
  await expect(page).toHaveURL(/size=a4/);
  await page.goto(`/print/${s.id}?doc=all`);
  await expect(page.getByRole("link", { name: "Receipt" })).toHaveAttribute("href", /size=a4/);
  if (canCount) expect(await pdfPages(page)).toBe(2);
});

test("after saving: one press opens the print window for both", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  // Count print windows, also the one of the hidden frame.
  await page.context().addInitScript(() => {
    window.print = () => {
      (window.top as unknown as { printed?: string[] }).printed ??= [];
      (window.top as unknown as { printed: string[] }).printed.push(location.pathname + location.search);
    };
  });
  const sender = uniquePhone("0916");
  const c = await login(PHONES.boleCounter);
  await mustSave(c, {
    extra: {
      sender: { phone: sender, name: "Regular Sender" },
      receiver: { phone: "0922111222", name: "Known Receiver" },
    },
  });

  await page.goto("/shipments/new");
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  await phones.nth(0).fill(sender);
  await phones.nth(0).blur();
  // The last receiver fills the phone, the name and the branch with one press.
  await page
    .getByTestId("last-receivers")
    .getByRole("button", { name: /Known Receiver/ })
    .click();
  await expect(page.getByRole("textbox", { name: "Full name" }).nth(1)).toHaveValue("Known Receiver");
  await expect(page.getByRole("combobox", { name: "Pickup branch" })).toHaveValue(/.+/);
  await page.getByRole("checkbox", { name: "Shoes", exact: true }).check();
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.getByRole("button", { name: "Print receipt and stickers" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { printed?: string[] }).printed))
    .toEqual([expect.stringMatching(/^\/print\/.+doc=all$/)]);
});

test("copy an item to a new shipment", async ({ browser }) => {
  const c = await login(PHONES.boleCounter);
  const s = await mustSave(c, { box: { description: "Blue bag with books" } });
  const page = await loginAs(browser, "0911000011");
  await page.goto(`/shipments?open=${s.id}`);
  await page.getByRole("link", { name: "Copy to a new shipment" }).click();
  await expect(page.getByRole("checkbox", { name: "Clothes" })).toBeChecked();
  await expect(page.getByPlaceholder(/More details/)).toHaveValue("Blue bag with books");
  await expect(page.getByRole("textbox", { name: "Full name" }).nth(1)).toHaveValue("Test Receiver");
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
});

test("a flight batch from the waiting list in two clicks", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.piassaCounter), { to: "Mekelle Center" });
  const page = await loginAs(browser, "0911000013"); // Piassa manager
  await page.goto("/batches");
  await page.getByRole("button", { name: "Make batch: to Mekelle" }).click();
  await page.getByRole("button", { name: "Make batch", exact: true }).click();
  await expect(page).toHaveURL(/\/batches\/[a-z0-9]+$/);
  await expect(page.getByRole("cell", { name: s.code })).toBeVisible();
});

test("the manager fixes a wrong category: the new price shows and the rest is paid", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const before = (await shipment(s.id)).total;
  const page = await loginAs(browser, "0911000010");
  await page.goto(`/shipments?open=${s.id}`);
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.getByRole("combobox", { name: "Box 1: category" }).selectOption({ label: "Medium box" });
  await expect(page.getByTestId("new-price")).toContainText("New total");
  await page.getByRole("combobox", { name: "How does the sender pay?" }).selectOption({ label: "Cash" });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("new-price")).toHaveCount(0);
  const now = await shipment(s.id);
  expect(now.total).toBeGreaterThan(before);
  expect(now.paidAmount).toBe(now.total);
});

test("change all prices: the owner sees the new prices first", async ({ browser }) => {
  const page = await loginAs(browser, "0911000001");
  await page.goto("/prices");
  await page.getByRole("button", { name: "Change all prices" }).click();
  await page.getByRole("textbox", { name: /By how many/ }).fill("10");
  await expect(page.getByRole("table", { name: "Examples" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Change \d+ price/ })).toBeEnabled();
});

test("change all prices: a price changed in the meantime, so the new prices show again", async ({ browser }) => {
  const token = await login(PHONES.owner);
  const route = (await call(token, "GET", "/prices")).data.routes[0];
  const url = `/prices?from=${route.fromCityId}&to=${route.toCityId}`;
  const [categoryId, byMoney] = Object.entries<Record<string, number>>((await call(token, "GET", url)).data.prices)[0];
  const [currency, old] = Object.entries(byMoney)[0];
  const put = (amount: number) =>
    call(token, "PUT", "/prices", {
      fromCityId: route.fromCityId,
      toCityId: route.toCityId,
      items: [{ categoryId, currency, amount }],
    });
  const page = await loginAs(browser, "0911000001");
  await page.goto("/prices");
  await page.getByRole("button", { name: "Change all prices" }).click();
  await page.getByRole("textbox", { name: /By how many/ }).fill("10");
  const save = page.getByRole("button", { name: /^Change \d+ price/ });
  await expect(save).toBeEnabled();
  await put(old + 1);
  await save.click();
  await expect(page.getByText("The prices changed since you looked")).toBeVisible();
  await expect(page.getByRole("table", { name: "Examples" })).toBeVisible();
  await expect(save).toBeEnabled();
  await put(old);
});

test("an item that goes back: both codes show, and the public page links to the new code", async ({ browser }) => {
  const s = await readyItem();
  const rq = await call(await login(PHONES.direManager), "POST", "/requests", {
    type: "RETURN",
    shipmentId: s.id,
    reason: "not wanted",
  });
  await call(await login(PHONES.owner), "POST", `/requests/${rq.data.request.id}`, { answer: "YES" });
  const trip = (await shipment(s.id)).returnTrip!;
  const page = await loginAs(browser, "0911000020"); // Dire Dawa manager
  await page.goto(`/shipments?open=${s.id}`);
  await page.getByRole("link", { name: trip.code }).click();
  await expect(page.getByText("This is the trip back of")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask for refund or return" })).toHaveCount(0);
  await page.goto(`/t/${s.code}`);
  await page.getByRole("link", { name: `Track ${trip.code}` }).click();
  await expect(page.getByRole("heading", { name: "Saved at the branch" })).toBeVisible();
});

test("money out: add a cost, remove it with a reason", async ({ browser }) => {
  const page = await loginAs(browser, "0911000010");
  await page.goto("/");
  await page.getByRole("link", { name: "Money out" }).click();
  await page.getByRole("button", { name: "Add money out" }).click();
  const what = `Tea ${Date.now()}`;
  await page.getByRole("textbox", { name: "What was it for?" }).fill(what);
  await page.getByRole("textbox", { name: "Amount" }).fill("75");
  await page.getByRole("button", { name: "Save", exact: true }).dblclick();
  const row = page.getByRole("row", { name: new RegExp(what) });
  await expect(row).toHaveCount(1);
  await row.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("textbox", { name: "Why is it wrong?" }).fill("typed wrong");
  await page.getByRole("button", { name: "Yes, remove" }).click();
  await expect(row).toContainText("Removed: typed wrong");
});

test("a sound and a message on any page when new items come", async ({ browser }) => {
  test.setTimeout(90_000);
  const s = await mustSave(await login(PHONES.boleCounter), { to: "Dire Dawa Center" });
  const page = await loginAs(browser, "0911000021");
  const first = page.waitForResponse((r) => r.url().includes("/incoming/ids"));
  await page.goto("/customers");
  await first;
  const { sendToAirport } = await import("../api/helpers");
  await sendToAirport([s.id]);
  await expect(page.getByText(/1 new item is coming to your branch/)).toBeVisible({ timeout: 45_000 });
});

test("settings: the reminder says how many messages go out, and the daily message can be turned on", async ({
  browser,
}) => {
  const page = await loginAs(browser, "0911000001");
  await page.goto("/settings");
  await page.getByText("Rules", { exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: /Pick up reminder/ })).toHaveValue("0");
  await page.getByRole("switch", { name: "Send me the day in one message" }).click();
  await expect(page.getByRole("combobox", { name: /At what time/ })).toHaveValue("20");
});

test("@phone new pages fit on a small screen, and Pick up has a camera button", async ({ browser }) => {
  const page = await loginAs(browser, "0911000010");
  for (const path of ["/money-out", "/pickup", "/batches"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(wide, path).toBeLessThanOrEqual(1);
  }
  await page.goto("/pickup");
  await expect(page.getByRole("button", { name: "Scan with the camera" })).toBeVisible();
});
