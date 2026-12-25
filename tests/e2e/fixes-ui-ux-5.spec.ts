// UI and UX fixes, fifth round (25 Dec 2026): full jobs from start to end, for each worker.
import { test, expect, type Page } from "./fixtures";
import { loginAs } from "./helpers";
import { PHONES, call, login, mustSave, randomPhone, readyItem } from "../api/helpers";

const MANAGER = "0911000010";
const COUNTER = "0911000011";
const DIRE_COUNTER = "0911000021";
const OWNER = "0911000001";

const photo = {
  name: "photo.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNkYPhfz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC",
    "base64",
  ),
};
/** The answers of this address come late, like on slow internet. */
const slow = (p: Page, url: string, ms: number) =>
  p.route(url, async (r) => {
    await new Promise((ok) => setTimeout(ok, ms));
    await r.continue();
  });
const field = (p: Page, name: string) => p.locator(`[data-field="${name}"]`);

test("scan: a fast USB scanner loses no box, and the same code can be typed again", async ({ browser }) => {
  const it = await readyItem({ boxes: 4 });
  const p = await loginAs(browser, DIRE_COUNTER);
  await p.goto("/scan?step=CHECK");
  await expect(p.getByRole("button", { name: "Just check" })).toHaveAttribute("aria-pressed", "true");
  await slow(p, "**/api/v1/scan", 400);
  const box = p.getByLabel("Code", { exact: true });
  await box.focus();
  for (const n of [1, 2, 3, 4]) {
    await p.keyboard.type(`${it.code}-${n}`);
    await p.keyboard.press("Enter");
  }
  await expect(box).toHaveValue("");
  const rows = p.locator("main a", { hasText: it.code });
  await expect(rows).toHaveCount(4);
  await box.fill(`${it.code}-1`);
  await box.press("Enter");
  await expect(rows).toHaveCount(5);
});

test("scan: with no internet the code stays on the screen and can be sent again", async ({ browser }) => {
  const it = await readyItem();
  const p = await loginAs(browser, DIRE_COUNTER);
  await p.goto("/scan?step=CHECK");
  await p.route("**/api/v1/scan", (r) => r.abort());
  // Typed before the page is ready, a code does nothing. Then type it again.
  await expect(async () => {
    await p.getByLabel("Code", { exact: true }).fill(`${it.code}-1`);
    await p.keyboard.press("Enter");
    await expect(p.getByText("No connection.")).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(p.getByText(`${it.code}-1`, { exact: true })).toBeVisible();
  await p.unroute("**/api/v1/scan");
  await p.getByRole("button", { name: "Try again" }).click();
  await expect(p.locator("main a", { hasText: it.code })).toHaveCount(1);
  await expect(p.getByText("No connection.")).toHaveCount(0);
});

test("new shipment: another phone takes the filled-in name away, a typed name stays", async ({ browser }) => {
  const t = await login(PHONES.boleCounter);
  const [a, b] = [randomPhone(), randomPhone()];
  await mustSave(t, {
    extra: { sender: { phone: a, name: "Abebe First" }, receiver: { phone: b, name: "Sara Second" } },
  });
  const p = await loginAs(browser, COUNTER);
  await p.goto("/shipments/new");
  for (const who of ["sender", "receiver"]) {
    const phone = field(p, `${who}.phone`);
    const name = field(p, `${who}.name`);
    await phone.fill(a);
    await phone.blur();
    await expect(name).toHaveValue("Abebe First");
    await phone.fill(b);
    await phone.blur();
    await expect(name).toHaveValue("Sara Second");
    await phone.fill(randomPhone());
    await phone.blur();
    await expect(name).toHaveValue("");
    await name.fill("My own name");
    await phone.fill(a);
    await phone.blur();
    await expect(name).toHaveValue("My own name");
  }
});

test("new shipment: Save waits for the photo, and the typed text stays", async ({ browser }) => {
  const p = await loginAs(browser, COUNTER);
  await p.goto("/shipments/new");
  const box = p.getByRole("group", { name: "Box 1", exact: true });
  await expect(box.getByLabel("Weight in kg")).toBeVisible();
  await expect(box.getByLabel("Value (what it is worth)")).toBeVisible();
  await slow(p, "**/api/v1/uploads*", 1500);
  await box.locator("input[type=file]").setInputFiles(photo);
  await expect(box.getByText("Uploading...")).toBeVisible();
  await expect(p.getByRole("button", { name: "Save shipment" })).toBeDisabled();
  await field(p, "boxes.0.description").fill("Red shoes");
  await expect(box.getByText("Change photo")).toBeVisible();
  await expect(field(p, "boxes.0.description")).toHaveValue("Red shoes");
  await expect(p.getByRole("button", { name: "Save shipment" })).toBeEnabled();
  // The photo can be taken away, and the same photo can be picked again.
  await box.getByRole("button", { name: "Remove the photo of the box" }).click();
  await expect(box.getByText("Change photo")).toHaveCount(0);
  await box.locator("input[type=file]").setInputFiles(photo);
  await expect(box.getByText("Change photo")).toBeVisible();
});

test("new shipment: a discount bigger than the price is stopped", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.goto("/shipments/new");
  await expect(field(m, "discount")).toBeVisible();
  await m.getByLabel("Pickup city").selectOption({ label: "Dire Dawa (DIR)" });
  // Wait for the price, then type a 0 too much.
  await expect(m.getByRole("group", { name: "Box 1", exact: true })).toContainText("ETB");
  await field(m, "discount").fill("99999");
  await expect(m.getByText("The discount is bigger than the price.")).toBeVisible();
  await m.getByRole("button", { name: "Save shipment" }).click();
  await expect(m.getByText("The discount is bigger than the price.")).toHaveCount(2);
  await expect(m.getByText("Shipment saved")).toHaveCount(0);
});

test("pick up: it says what is missing, and Back closes only the item", async ({ browser }) => {
  const it = await readyItem();
  const p = await loginAs(browser, DIRE_COUNTER);
  await p.goto("/");
  await p.goto(`/pickup?code=${it.code}`);
  await expect(p.getByText("First check the ID card (1).")).toBeVisible();
  await p.getByText("I checked the ID card.").click();
  await expect(p.getByRole("button", { name: /give the item/ })).toBeEnabled();
  await p.getByRole("button", { name: "Someone else" }).click();
  await expect(p.getByText("Type the name of the person who picks up (2).")).toBeVisible();
  await p.goBack();
  await expect(p.getByLabel("Code or phone of the receiver")).toBeVisible();
  await expect(p).toHaveURL(/\/pickup/);
});

test("search: no internet is not 'Nothing found', and Enter waits for the answer", async ({ browser }) => {
  const it = await readyItem();
  const p = await loginAs(browser, DIRE_COUNTER);
  const box = p.getByPlaceholder(/Page, code/);
  // The page hears the keys only when it is ready.
  const openSearch = () =>
    expect(async () => {
      await p.keyboard.press("Control+k");
      await expect(box).toBeVisible({ timeout: 1000 });
    }).toPass();
  await openSearch();
  await p.route("**/api/v1/search*", (r) => r.abort());
  await box.fill(it.code);
  await expect(p.getByText("No connection.")).toBeVisible();
  await expect(p.getByText("Nothing found.")).toHaveCount(0);
  // Enter tries again, and opens the item.
  await p.unroute("**/api/v1/search*");
  await box.press("Enter");
  const item = p.getByRole("dialog").filter({ hasText: it.code });
  await expect(item).toBeVisible();
  await expect(p).toHaveURL(/open=/);
  await p.goto("/");
  await slow(p, "**/api/v1/search*", 500);
  await openSearch();
  await box.fill(it.code);
  await box.press("Enter");
  await expect(p).toHaveURL(/open=/);
  await expect(item).toBeVisible();
});

test("a list from the server never stays on an empty page", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.goto("/shipments?page=9999");
  await expect(m.locator("main table tbody tr").first()).toBeVisible();
  await expect(m).not.toHaveURL(/page=9999/);
});

test("flight batch: 'Given to airline' says at once what is missing", async ({ browser }) => {
  const t = await login(PHONES.boleManager);
  const cities = (await call(t, "GET", "/cities")).data.cities as { id: string; name: string }[];
  const made = await call(t, "POST", "/batches", { toCityId: cities.find((c) => c.name === "Dire Dawa")!.id });
  expect(made.status).toBe(200);
  const m = await loginAs(browser, MANAGER);
  await m.goto(`/batches/${made.data.batch.id}`);
  await m.getByRole("button", { name: "Given to airline" }).click();
  await expect(m.getByText("This batch has no items yet. Add items first.")).toBeVisible();
  await expect(m.getByRole("dialog")).toHaveCount(0);
  await m.getByRole("button", { name: "Change the flight details" }).click();
  await m.getByLabel("Flight number").fill("et 777");
  await m.getByRole("button", { name: "Save", exact: true }).click();
  await expect(m.getByText("ET 777")).toBeVisible();
});

test("prices: a new category keeps the typed prices, and a copied route shows its new prices", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/prices");
  const price = o.getByLabel("Small box, ETB");
  await expect(price).not.toHaveValue(""); // the prices are loaded
  const before = await price.inputValue();
  await price.fill("7777");
  await o.getByRole("button", { name: "Categories" }).click();
  const name = `Test ${Date.now() % 100000}`;
  await o.getByLabel("New category: name").fill(name);
  await o.getByRole("button", { name: "Add", exact: true }).click();
  await expect(o.getByText("Category added.")).toBeVisible();
  await o.keyboard.press("Escape");
  await expect(o.getByLabel(`${name}, ETB`)).toBeVisible();
  await expect(price).toHaveValue("7777");
  // Copy another route. The screen must show what is in the database now.
  await o.reload();
  await expect(price).toHaveValue(before);
  const from = o.getByLabel("From city").first();
  const to = o.getByLabel("To city").first();
  const old = { from: await from.inputValue(), to: await to.inputValue() };
  const token = await login(PHONES.owner);
  const url = `/prices?from=${old.from}&to=${old.to}`;
  const saved = (await call(token, "GET", url)).data.prices as Record<string, Record<string, number>>;
  await o.getByRole("button", { name: "Copy from route" }).click();
  const w = o.getByRole("dialog");
  await w.getByLabel("From city").selectOption(old.to);
  await w.getByLabel("To city").selectOption(old.from);
  // The way back gets another price first, so that the copy changes something.
  const cat = Object.keys(saved).find((c) => String(saved[c].ETB) === before)!;
  const put = (f: string, t: string, amount: number) =>
    call(token, "PUT", "/prices", {
      fromCityId: f,
      toCityId: t,
      items: [{ categoryId: cat, currency: "ETB", amount }],
    });
  const back = (await call(token, "GET", `/prices?from=${old.to}&to=${old.from}`)).data.prices[cat].ETB as number;
  await put(old.to, old.from, 4321);
  await w.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(price).toHaveValue("4321");
  // Everything back as it was.
  await put(old.to, old.from, back);
  const items = Object.entries(saved).flatMap(([categoryId, m]) =>
    Object.entries(m).map(([currency, amount]) => ({ categoryId, currency, amount })),
  );
  await call(token, "PUT", "/prices", { fromCityId: old.from, toCityId: old.to, items });
});

test("my account: a closed password window forgets what was typed", async ({ browser }) => {
  const p = await loginAs(browser, COUNTER);
  const open = async () => {
    await p.getByRole("button", { name: "My account" }).click();
    await p.getByRole("button", { name: "Change my password" }).click();
  };
  await open();
  await expect(p.getByText("Not an easy one, like 123456")).toBeVisible();
  await field(p, "current").fill("secret-one");
  await p.getByRole("button", { name: "Cancel" }).click();
  await open();
  await expect(field(p, "current")).toHaveValue("");
});
