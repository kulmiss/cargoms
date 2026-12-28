// The 8 shorter jobs, clicked in a real browser. Each test uses only the clicks we promised.
import { test, expect, type Page } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";
import { BASE, branch, call, login, PHONES, mustSave, readyItem, shipment } from "../api/helpers";
import { testDb } from "../api/db";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const DIRE = "0911000021"; // Dire Dawa counter
const codeBox = (p: Page) => p.getByRole("textbox", { name: "Code or phone of the receiver" });

test("@phone pick up: two customers, one after the other, with no click in between", async ({ browser }) => {
  const [a, b] = [await readyItem(), await readyItem()];
  const page = await loginAs(browser, DIRE);
  await page.goto("/pickup");
  for (const s of [a, b]) {
    await codeBox(page).fill(s.code);
    await page.getByRole("checkbox", { name: /I checked the ID card/ }).check();
    await page.getByRole("button", { name: "Done — give the item" }).click();
    const done = page.getByRole("status").filter({ hasText: "Item given out" });
    await expect(done).toContainText(s.code);
    await expect(done).toBeInViewport();
    // The item is gone from the list at once.
    await expect(page.getByRole("button", { name: new RegExp(s.code) })).toHaveCount(0, { timeout: 300 });
    await expect(codeBox(page)).toHaveValue("");
    await expect(codeBox(page)).toBeFocused();
    expect((await shipment(s.id)).status).toBe("PICKED_UP");
  }
  // The green line goes away with the next item.
  await codeBox(page).fill((await readyItem()).code);
  await expect(page.getByText("Item given out")).toHaveCount(0);
});

test("save and print: one press saves and opens the print window, one time", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await page.context().addInitScript(() => {
    window.print = () => {
      (window.top as unknown as { printed?: string[] }).printed ??= [];
      (window.top as unknown as { printed: string[] }).printed.push(location.pathname + location.search);
    };
  });
  const printed = () => page.evaluate(() => (window as unknown as { printed?: string[] }).printed ?? []);
  const fill = async () => {
    const phones = page.getByRole("textbox", { name: /^Phone/ });
    const names = page.getByRole("textbox", { name: "Full name" });
    const dire = await branch("Dire Dawa Center");
    await page.locator(`input[type=radio][value="${dire.cityId}"]`).check();
    await page.getByRole("combobox", { name: "Pickup branch" }).selectOption(dire.id);
    await phones.nth(0).fill(uniquePhone("0917"));
    await names.nth(0).fill("Print Sender");
    await phones.nth(1).fill(uniquePhone("0918"));
    await names.nth(1).fill("Print Receiver");
  };
  await page.goto("/shipments/new");
  await fill();
  // A mistake in the form: nothing is saved and nothing prints.
  await page.getByRole("button", { name: "Save and print" }).click();
  await expect(
    page
      .getByRole("alert")
      .or(page.getByText(/please pick what is inside/i))
      .first(),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toHaveCount(0);
  expect(await printed()).toEqual([]);
  await page.getByRole("checkbox", { name: "Shoes", exact: true }).check();
  await page.getByRole("button", { name: "Save and print" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await expect.poll(printed).toEqual([expect.stringMatching(/^\/print\/.+doc=all$/)]);
  // The next one, with the normal button: it does not print by itself.
  await page.getByRole("button", { name: /^New shipment/ }).click();
  await fill();
  await page.getByRole("checkbox", { name: "Other", exact: true }).check();
  await page.getByRole("button", { name: "Save shipment" }).click();
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await printed()).toHaveLength(1);
});

test("driver: one press on My trips opens Scan with the camera", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const m = await login(PHONES.boleManager);
  const dest = await branch("Dire Dawa Center");
  const driver = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.boleDriver } });
  const made = await call(m, "POST", "/batches", {
    toCityId: dest.cityId,
    flightNumber: "ET1",
    driverOutId: driver.id,
  });
  await call(m, "POST", `/batches/${made.data.batch.id}/items`, { add: [s.id] });
  const page = await loginAs(browser, "0911000060");
  await page.goto("/trips");
  await page
    .locator("div.card")
    .filter({ hasText: made.data.batch.code })
    .getByRole("link", { name: "Scan boxes at the airport" })
    .click();
  await expect(page).toHaveURL(/step=AIRPORT_OUT/);
  await expect(page.getByRole("button", { name: "Stop the camera" })).toBeVisible();
  // No camera here: the message is clear, and typing the code still works.
  await page.getByRole("textbox", { name: "Code", exact: true }).fill(`${s.code}-1`);
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect.poll(async () => (await shipment(s.id)).status).toBe("AT_AIRPORT");
  // From the menu the camera stays closed.
  await page.goto("/scan");
  await expect(page.getByRole("button", { name: "Scan with the camera" })).toBeVisible();
});

test("@phone give out an item from its own window", async ({ browser }) => {
  const s = await readyItem();
  const page = await loginAs(browser, DIRE);
  await page.goto(`/shipments?open=${s.id}`);
  await page.getByRole("link", { name: "Give out" }).click();
  await expect(page.getByRole("checkbox", { name: /I checked the ID card/ })).toBeVisible();
  // The window with all details on the Pick up page has no such button.
  await page.getByRole("button", { name: "See all details" }).click();
  await expect(page.getByRole("dialog")).toContainText(s.code);
  await expect(page.getByRole("link", { name: "Give out" })).toHaveCount(0);
  // The branch that sent it cannot give it out.
  const other = await loginAs(browser, "0911000011");
  await other.goto(`/shipments?open=${s.id}`);
  await expect(other.getByRole("dialog")).toContainText(s.code);
  await expect(other.getByRole("link", { name: "Give out" })).toHaveCount(0);
});

test("a new shipment from the Customers list", async ({ browser }) => {
  const phone = uniquePhone("0919");
  await mustSave(await login(PHONES.boleCounter), {
    extra: { sender: { phone, name: "Almaz Again" }, receiver: { phone: "0922111333", name: "Her Brother" } },
  });
  const page = await loginAs(browser, "0911000011");
  await page.goto(`/customers?q=${phone}`);
  await page.getByRole("link", { name: "New shipment from Almaz Again" }).click();
  await expect(page.getByRole("textbox", { name: /^Phone/ }).nth(0)).toHaveValue(new RegExp(phone.slice(1)));
  await expect(page.getByRole("textbox", { name: "Full name" }).nth(0)).toHaveValue("Almaz Again");
  await expect(page.getByTestId("last-receivers").getByRole("button", { name: /Her Brother/ })).toBeVisible();
  await expect(page).toHaveURL(/\/shipments\/new$/);
});

test("given to airline without a flight number: type it and press Yes", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const m = await login(PHONES.boleManager);
  const dest = await branch("Dire Dawa Center");
  const id = (await call(m, "POST", "/batches", { toCityId: dest.cityId })).data.batch.id;
  await call(m, "POST", `/batches/${id}/items`, { add: [s.id] });
  const page = await loginAs(browser, "0911000010");
  await page.goto(`/batches/${id}`);
  await page.getByRole("button", { name: "Given to airline" }).click();
  // It cannot be undone, so the window says it clearly. "No" changes nothing.
  await expect(page.getByRole("dialog").getByText("You can't undo this.")).toBeVisible();
  await page.getByRole("button", { name: "No, go back" }).click();
  expect((await shipment(s.id)).status).toBe("IN_BATCH");
  await page.getByRole("button", { name: "Given to airline" }).click();
  await page.getByRole("button", { name: "Yes, the airline has them" }).click();
  await expect(page.getByText("Please type the flight number first.")).toBeVisible();
  await page.getByRole("dialog").getByRole("textbox", { name: "Flight number" }).fill("et 108");
  await page.getByRole("button", { name: "Yes, the airline has them" }).click();
  await expect(page.getByText("Batch step changed.")).toBeVisible();
  await expect(page.getByText("ET 108")).toBeVisible();
  expect((await shipment(s.id)).status).toBe("AT_AIRPORT");
});

test("the driver corrects the flight number in My trips, without a waybill", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter));
  const m = await login(PHONES.boleManager);
  const driver = (await call(await login(PHONES.boleDriver), "GET", "/auth/me")).data.user;
  const made = await call(m, "POST", "/batches", {
    toCityId: (await branch("Dire Dawa Center")).cityId,
    flightNumber: "ET 100",
    shipmentIds: [s.id],
    driverOutId: driver.id,
  });
  const { id, code } = made.data.batch;
  const manager = await loginAs(browser, "0911000010");
  await manager.goto(`/batches/${id}`);
  await manager.getByRole("button", { name: "Given to airline" }).click();
  await expect(manager.getByRole("dialog").getByText("You don't need this button now.")).toBeVisible();
  const page = await loginAs(browser, "0911000060");
  await page.goto("/trips");
  const card = page.locator(".card").filter({ hasText: code });
  await card.getByRole("button", { name: "Type the air waybill number" }).click();
  await card.getByRole("textbox", { name: "Flight number" }).fill("et 999");
  await card.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await expect(card.getByText("Flight ET 999")).toBeVisible();
});

test("the bell opens the answer window: return and damage", async ({ browser }) => {
  const s = await readyItem();
  const dm = await login(PHONES.direManager);
  await call(dm, "POST", "/requests", { type: "RETURN", shipmentId: s.id, reason: "Nobody wants it" });
  const page = await loginAs(browser, "0911000001"); // owner
  const bell = async (title: string) => {
    await page.getByRole("button", { name: /^Alerts/ }).click();
    await page.getByRole("dialog", { name: "Alerts" }).getByRole("button", { name: title }).click();
  };
  await bell(`Return asked: ${s.code}`);
  const box = page.getByRole("dialog", { name: `Return: ${s.code}` });
  await expect(box).toContainText("Nobody wants it");
  // Close it: it stays closed, also after a refresh.
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await expect(page).toHaveURL(/\/requests$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Refunds and returns" })).toBeVisible();
  await expect(box).toHaveCount(0);
  // The same alert again, while this page is open.
  await bell(`Return asked: ${s.code}`);
  await box.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.getByText("Answer saved. The branch was told.")).toBeVisible();
  // An old alert: no window, only a message.
  await bell(`Return asked: ${s.code}`);
  await expect(page.getByText("This question already has an answer.")).toBeVisible();
  await expect(box).toHaveCount(0);

  // Damage
  const t = await login(PHONES.superAdmin);
  await call(t, "POST", "/features", { key: "damage", enabled: true, confirm: true });
  const hurt = await mustSave(await login(PHONES.boleCounter));
  const counter = await login(PHONES.boleCounter);
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(Buffer.from(PNG, "base64"))], { type: "image/png" }), "wet.png");
  const up = await fetch(`${BASE}/api/v1/uploads?folder=damage`, {
    method: "POST",
    body: form,
    headers: { authorization: `Bearer ${counter}` },
  });
  const made = await call(counter, "POST", "/damage", {
    shipmentId: hurt.id,
    boxNumbers: [1],
    note: "Box is wet",
    photos: [(await up.json()).url],
  });
  expect(made.status, JSON.stringify(made.data)).toBe(200);
  await page.goto("/"); // another page: the list of alerts is loaded again
  await bell(`Damage reported: ${hurt.code}`);
  const decide = page.getByRole("dialog", { name: `Damage: ${hurt.code}` });
  await decide.getByRole("radio", { name: /No action/ }).click();
  await decide.getByRole("button", { name: "Save answer" }).click();
  await expect(decide).toHaveCount(0);
});

test("count all supplies in one window", async ({ browser }) => {
  const page = await loginAs(browser, "0911000010");
  await page.goto("/supplies");
  await page.getByRole("button", { name: "Count all" }).click();
  const box = page.getByRole("dialog", { name: "Count all supplies" });
  await expect(box.getByRole("button", { name: "Save" })).toBeDisabled(); // nothing is counted yet
  const inputs = box.getByRole("textbox", { name: /how many do you really have/ });
  expect(await inputs.count()).toBeGreaterThan(1);
  await expect(inputs.first()).toHaveValue("");
  await inputs.nth(0).fill("4321");
  await inputs.nth(1).fill("1234");
  await box.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. 2 supplies counted.")).toBeVisible();
  // Only the number, not the whole row: other tests make supplies with random numbers in the name.
  await expect(page.getByRole("cell", { name: /^4321\b/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: /^1234\b/ })).toBeVisible();
});
