import { expect, test } from "./fixtures";
import { testDb } from "../api/db";

// The customer website: nobody is logged in here.

const PAGES = {
  "/": "Send a box to another city. We fly it.",
  "/track": "Track your box",
  "/how-it-works": "How it works",
  "/branches": "Find a branch",
  "/cannot-send": "What you can't send",
  "/about": "We move boxes between cities",
  "/contact": "Help and contact",
};

test("every page opens from the menu, and nothing is wider than the screen @phone", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  for (const [path, title] of Object.entries(PAGES)) {
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole("navigation", { name: "Main menu" }).locator(`a[href="${path}"]`).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.locator('#site-nav a[aria-current="page"]')).toHaveAttribute("href", path);
    // Customers do not see the staff login. Staff open /login themselves.
    await expect(page.locator('a[href^="/login"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("a customer types a code on Home and sees the steps and the pickup branch @phone", async ({ page }) => {
  const s = await testDb.shipment.findFirstOrThrow({
    where: { status: "READY" },
    include: { destBranch: true, sender: true, receiver: true },
  });
  await page.goto("/");
  await page.getByLabel("Tracking code").fill(` ${s.code.toLowerCase()} `);
  await page.getByRole("button", { name: "Track my box" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ready to pick up" })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText("Ready to pick up");
  await expect(page.getByRole("heading", { name: s.destBranch.name })).toBeVisible();
  // Never the names or phones of the customers.
  const text = await page.locator("main").innerText();
  for (const secret of [s.sender.name, s.sender.phone, s.receiver.name, s.receiver.phone])
    expect(text).not.toContain(secret);
});

test("a wrong code gives a clear answer", async ({ page }) => {
  // Its own internet address: many wrong codes from one address bring a small question for everybody there.
  const address = `10.77.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": address });
  await page.goto("/track");
  await page.getByLabel("Tracking code").fill("ADD-00001");
  await page.getByRole("button", { name: "Track", exact: true }).click();
  await expect(page.getByRole("heading", { name: "We cannot find this code" })).toBeVisible();
});

test("branches: press a city on Home, search, and pick another city @phone", async ({ page }) => {
  // Other tests add branches, so we count them.
  const inCity = (code: string) => testDb.branch.count({ where: { active: true, city: { code, active: true } } });
  await page.goto("/");
  await page.getByRole("link", { name: /^Mogadishu/ }).click();
  await expect(page.locator("article")).toHaveCount(await inCity("MGQ"));
  await expect(page.getByRole("heading", { name: "Mogadishu KM4" })).toBeVisible();
  await page.getByLabel("Find a branch").fill("kenya");
  await expect(page.getByRole("heading", { name: "Nairobi Eastleigh" })).toBeVisible();
  await page.getByLabel("Find a branch").fill("zzz");
  await expect(page.getByText("We have no branch with this name.")).toBeVisible();
  await page.getByRole("button", { name: "Addis Ababa" }).click();
  await expect(page.locator("article")).toHaveCount(await inCity("ADD"));
});

test("Home: a new customer finds a branch at the top, and questions open and close @phone", async ({ page }) => {
  await page.goto("/");
  const first = page.getByText("It depends on what you send");
  const second = page.getByText("Your code and your ID card.");
  await expect(first).toBeVisible();
  await expect(second).toBeHidden();
  await page.getByText("What do I need for pickup?").click();
  await expect(second).toBeVisible();
  // Also with the keyboard.
  await page.keyboard.press("Enter");
  await expect(second).toBeHidden();

  const top = page.locator('[data-part="top"]');
  await expect(top.getByText("Want to send a box?")).toBeVisible();
  await top.getByRole("link", { name: "Find a branch" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Find a branch" })).toBeVisible();
});

test("Help shows phone numbers that can be called, one for each city @phone", async ({ page }) => {
  await page.goto("/contact");
  const phones = page.locator('main a[href^="tel:"]');
  const cities = await testDb.city.count({ where: { active: true, branches: { some: { active: true } } } });
  await expect(phones).toHaveCount(Math.min(cities, 5));
  await expect(phones.first()).toHaveAttribute("href", /^tel:\+\d+$/);
  await page.getByRole("link", { name: "See all branches" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Find a branch" })).toBeVisible();
});

test("Track shows where the code is, and an example code @phone", async ({ page }) => {
  await page.goto("/track");
  await expect(page.getByRole("heading", { name: "Look at your receipt" })).toBeVisible();
  await expect(page.locator(".paper mark")).toHaveText(/^[A-Z]{3}-\d{5}$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
