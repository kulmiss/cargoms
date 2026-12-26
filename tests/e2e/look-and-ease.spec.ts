// The 10 changes for look and ease of use (26 Dec 2026, see docs/DECISIONS.md).
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { call, login, mustSave, readyItem, PHONES } from "../api/helpers";

const OWNER = "0911000001";
const MANAGER = "0911000010"; // Bole
const COUNTER = "0911000011"; // Bole

test("Home: 'To do now' takes the manager to the job", async ({ browser }) => {
  await mustSave(await login(PHONES.boleCounter));
  const p = await loginAs(browser, MANAGER);
  const todo = p.getByTestId("todo");
  await expect(todo.getByText("Make a flight batch")).toBeVisible();
  await todo.getByRole("link", { name: "Make batch: Make a flight batch" }).click();
  await expect(p).toHaveURL(/\/batches/);
});

test("an item shows its step in one line, and the pick up list says how long it waits", async ({ browser }) => {
  const s = await readyItem();
  const p = await loginAs(browser, "0911000021"); // Dire Dawa counter
  await p.goto("/pickup");
  await expect(p.getByRole("button", { name: new RegExp(s.code) })).toContainText("Ready since today");
  await p.goto(`/shipments?open=${s.id}`);
  const now = p.getByTestId("step-line").locator("[aria-current=step]");
  await expect(now).toHaveText("Ready");
  await expect(p.getByTestId("step-line").getByLabel("Done:")).toHaveCount(4);
});

test("New shipment: city buttons work with the keyboard too", async ({ browser }) => {
  const p = await loginAs(browser, COUNTER);
  await p.goto("/shipments/new");
  const city = (name: string) => p.getByRole("radio", { name });
  await city("Dire Dawa (DIR)").check();
  await expect(p.getByRole("combobox", { name: "Pickup branch" })).toHaveValue(/.+/);
  await city("Dire Dawa (DIR)").press("ArrowRight");
  await expect(city("Jimma (JIM)")).toBeChecked();
});

test("Reports: no report name is hidden at the side", async ({ browser }) => {
  const p = await loginAs(browser, OWNER);
  await p.goto("/reports");
  const tabs = p.getByRole("tab");
  await expect(tabs.nth(5)).toBeVisible();
  for (let i = 0; i < (await tabs.count()); i++) await expect(tabs.nth(i)).toBeInViewport({ ratio: 1 });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByRole("combobox", { name: "Report", exact: true }).selectOption({ label: "Not picked up" });
  await expect(p).toHaveURL(/tab=not_picked_up/);
});

test("Branding: the preview shows the new name and color before Save", async ({ browser }) => {
  const p = await loginAs(browser, OWNER);
  await p.goto("/settings");
  const preview = p.getByTestId("brand-preview");
  await p.getByLabel("Company name").fill("Blue Bird Cargo");
  await p.getByRole("button", { name: "#0f766e" }).click();
  await expect(preview.getByText("Blue Bird Cargo")).toBeVisible();
  await expect(preview.getByText("New shipment")).toHaveCSS("background-color", "rgb(15, 118, 110)");
  // Nothing is saved.
  expect((await call(await login(PHONES.owner), "GET", "/settings")).data.settings.branding.name).not.toBe(
    "Blue Bird Cargo",
  );
});

test("@phone the bar at the bottom opens pages and the menu; New shipment shows price and Save there", async ({
  browser,
}) => {
  const p = await loginAs(browser, COUNTER);
  test.skip((p.viewportSize()?.width ?? 0) >= 1024, "big screen: the side menu is always there");
  const bar = p.getByRole("navigation", { name: "Main pages" });
  await bar.getByRole("link", { name: "Pick up" }).click();
  await expect(p).toHaveURL(/\/pickup/);
  await expect(bar.getByRole("link", { name: "Pick up" })).toHaveAttribute("aria-current", "page");
  await bar.getByRole("button", { name: "Menu" }).click();
  await expect(p.getByRole("button", { name: "Close menu" })).toBeVisible();
  await p.getByRole("button", { name: "Close menu" }).click();
  await bar.getByRole("link", { name: "New shipment" }).click();
  await expect(p.getByRole("button", { name: "Save shipment" })).toBeInViewport({ ratio: 1 });
  await expect(bar).toBeHidden();
  // The last box of the form can be scrolled above the bar.
  await p.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  const save = p.getByRole("button", { name: "Save shipment" });
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const price = p.getByText(/^Box 1 ·/).last();
  await expect(price).toBeInViewport();
  expect((await price.boundingBox())!.y).toBeLessThan((await save.boundingBox())!.y);
});
