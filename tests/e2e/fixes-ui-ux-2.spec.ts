// UI and UX fixes, second round (24 Dec 2026): typed text that got lost, Back on a phone, tables that were cut, easy words.
import { test, expect, type Page } from "./fixtures";
import { loginAs } from "./helpers";

const MANAGER = "0911000010";
const OWNER = "0911000001";
const phoneSize = { width: 360, height: 700 };
const tabletSize = { width: 820, height: 1100 };

const ask = (p: Page) => p.getByRole("dialog", { name: "Leave without saving?" });
const menu = (p: Page, name: string) => p.getByRole("link", { name, exact: true }).first();

test("Prices: typed prices are not lost by a link, another route, or Back", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/workers");
  await menu(o, "Prices").click();
  const box = o.getByRole("textbox", { name: /, ETB$/ }).first();
  await expect(box).toBeVisible();
  const old = await box.inputValue();
  await box.fill("98765");
  await menu(o, "Workers").click();
  await expect(ask(o)).toBeVisible();
  await ask(o).getByRole("button", { name: "No, go back" }).click();
  await expect(box).toHaveValue("98765");
  await o.getByRole("button", { name: "Swap the two cities" }).click();
  await expect(ask(o)).toBeVisible();
  await ask(o).getByRole("button", { name: "No, go back" }).click();
  await o.goBack();
  await expect(ask(o)).toBeVisible();
  await ask(o).getByRole("button", { name: "No, go back" }).click();
  await expect(box).toHaveValue("98765");
  // The old text is back: nothing to lose, so no question.
  await box.fill(old);
  await menu(o, "Workers").click();
  await expect(o).toHaveURL(/\/workers$/);
});

test("Settings: another tab asks first, for text and for on/off buttons, and a save is not asked again", async ({
  browser,
}) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/settings");
  await o.getByLabel("Slogan").fill("Not saved words");
  await o.getByRole("button", { name: "Rules", exact: true }).click();
  await expect(ask(o)).toBeVisible();
  await ask(o).getByRole("button", { name: "No, go back" }).click();
  await expect(o.getByLabel("Slogan")).toHaveValue("Not saved words");
  await o.getByRole("button", { name: "Rules", exact: true }).click();
  await ask(o).getByRole("button", { name: "Leave and lose it" }).click();
  const flip = o.getByRole("switch", { name: "Tell me when the daily backup worked" });
  const was = await flip.getAttribute("aria-checked");
  await flip.click();
  await o.getByRole("button", { name: "Branding", exact: true }).click();
  await expect(ask(o)).toBeVisible();
  await ask(o).getByRole("button", { name: "No, go back" }).click();
  await flip.click();
  await expect(flip).toHaveAttribute("aria-checked", was!);
  await o.getByRole("button", { name: "Save rules" }).click();
  await expect(o.getByText("Saved.", { exact: true })).toBeVisible();
  await o.getByRole("button", { name: "Branding", exact: true }).click();
  await expect(o.getByLabel("Slogan")).not.toHaveValue("Not saved words");
});

test("Shipments: the search and filters stay after Back and after a refresh", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.goto("/shipments");
  const search = m.getByPlaceholder("Code, phone or name");
  await search.pressSequentially("ADD-");
  await m.getByRole("button", { name: "Filter" }).click();
  await m.getByLabel("Status").selectOption("SAVED");
  await expect(m).toHaveURL(/q=ADD-.*status=SAVED/);
  await menu(m, "Customers").click();
  await expect(m).toHaveURL(/\/customers/);
  await m.goBack();
  await expect(search).toHaveValue("ADD-");
  await m.reload();
  await expect(search).toHaveValue("ADD-");
  await m.getByRole("button", { name: "Filter" }).click();
  await expect(m.getByLabel("Status")).toHaveValue("SAVED");
  // The menu link gives the clean list again.
  await menu(m, "Shipments").click();
  await expect(search).toHaveValue("");
});

test("phone: Back closes a window or the menu, keeps typed text, and then one press leaves the page", async ({
  browser,
}) => {
  const o = await loginAs(browser, OWNER);
  await o.setViewportSize(phoneSize);
  await o.goto("/customers");
  await o.goto("/workers");
  await o.getByRole("button", { name: "Open menu" }).click();
  await expect(o.getByRole("button", { name: "Close menu" })).toBeVisible();
  await o.goBack();
  await expect(o.getByRole("button", { name: "Close menu" })).toHaveCount(0);
  await expect(o).toHaveURL(/\/workers$/);
  await o.getByRole("button", { name: "Add worker" }).click();
  const win = o.getByRole("dialog", { name: "Add worker" });
  await win.getByRole("textbox").first().fill("Abel");
  for (let i = 0; i < 2; i++) {
    await o.goBack();
    await expect(o.getByText("Your text is not saved yet.").first()).toBeVisible();
    await expect(win.getByRole("textbox").first()).toHaveValue("Abel");
  }
  await o.keyboard.press("Escape");
  await expect(win.getByRole("textbox").first()).toHaveValue("Abel");
  await win.getByRole("button", { name: "Cancel" }).click();
  await expect(win).toHaveCount(0);
  await o.goBack();
  await expect(o).toHaveURL(/\/customers/);
});

test("a form error marks the box and puts the cursor in it; Enter saves", async ({ browser }) => {
  const o = await loginAs(browser, OWNER);
  await o.goto("/workers");
  await o.getByRole("button", { name: "Add worker" }).click();
  const win = o.getByRole("dialog", { name: "Add worker" });
  const name = win.getByLabel("Name");
  await name.focus();
  await o.keyboard.press("Enter");
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toBeFocused();
  await name.fill("Abel Tesfaye");
  await expect(name).not.toHaveAttribute("aria-invalid", "true");
  await win.getByRole("button", { name: "Save" }).click();
  await expect(win.locator("[data-field=phone]")).toBeFocused();
  // The message is not on top of the Save button.
  const toast = (await o.locator("[aria-live=polite] > div").last().boundingBox())!;
  const save = (await win.getByRole("button", { name: "Save" }).boundingBox())!;
  expect(toast.y + toast.height).toBeLessThan(save.y);
});

test("tablet: a list shows cards, and a table that is wider than the screen says so", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.setViewportSize(tabletSize);
  // Since the fourth round a list with many columns shows cards here, so nothing is outside the screen.
  await m.goto("/shipments");
  await expect(m.locator("main div[tabindex='0']").filter({ hasText: "Route:" }).first()).toBeVisible();
  await expect(m.getByTestId("slide-hint").filter({ visible: true })).toHaveCount(0);
  // Tables that are not lists (Reports) can still be wider.
  await m.goto("/reports?tab=money");
  const table = m.locator("table").last();
  await expect(table.locator("tbody tr").first()).toBeVisible();
  const cut = await m
    .locator("table")
    .evaluateAll((all) => all.filter((t) => t.scrollWidth > t.parentElement!.clientWidth + 8).length);
  await expect(m.getByTestId("slide-hint").filter({ visible: true })).toHaveCount(cut);
});

test("phone: More button, open tab, route list and item list", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.setViewportSize(phoneSize);
  await m.goto("/shipments?status=SAVED");
  await m.locator("main div[tabindex='0']").filter({ hasText: "Route:" }).first().click();
  const panel = m.getByRole("dialog");
  await expect(panel.getByRole("button", { name: "More" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Cancel shipment" })).toBeHidden();
  await panel.getByRole("button", { name: "More" }).click();
  await expect(panel.getByRole("button", { name: "Cancel shipment" })).toBeVisible();

  const o = await loginAs(browser, OWNER);
  await o.setViewportSize(phoneSize);
  await o.goto("/supplies?tab=list");
  const tab = o.getByRole("button", { name: "Supply list" });
  await expect
    .poll(async () => {
      const r = (await tab.boundingBox())!;
      return r.x >= 0 && r.x + r.width <= phoneSize.width;
    })
    .toBe(true);
  await o.goto("/prices");
  await o
    .getByRole("button", { name: /\d+ prices?$/ })
    .last()
    .click();
  await expect(o.getByRole("combobox", { name: "From city" })).toBeInViewport();

  const id = await m.evaluate(async () => (await (await fetch("/api/v1/batches?take=1")).json()).batches[0].id);
  await m.goto(`/print/batch/${id}`);
  await expect(m.locator("table")).toBeVisible();
  expect(await m.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(phoneSize.width);
});

test("easy words: activity details, test message, browser tab", async ({ browser }) => {
  const m = await loginAs(browser, MANAGER);
  await m.goto("/activity");
  await expect(m).toHaveTitle(/^Activity Log · /);
  await m.locator("tbody tr").first().click();
  const panel = m.getByRole("dialog");
  await expect(panel.getByText("Who", { exact: true })).toBeVisible();
  await expect(panel).not.toContainText(/[{}]|createdAt|T\d\d:\d\d:/);

  const o = await loginAs(browser, OWNER);
  await o.goto("/messages");
  await expect(o).toHaveTitle(/^Messages · /);
  await o.getByRole("button", { name: "Send a test" }).click();
  await o.getByRole("dialog").getByRole("button", { name: "Send" }).click();
  await expect(o.getByText(/Please type the phone number with the country code/)).toBeVisible();
});
