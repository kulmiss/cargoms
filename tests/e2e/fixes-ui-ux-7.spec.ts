// UI and UX fixes, seventh round (28 Dec 2026): very small phones (320), very long names, the receipt,
// the "Landing page" editor and a wrong web address.
import { test, expect, type Browser, type Page } from "./fixtures";
import { loginAs } from "./helpers";
import { testDb } from "../api/db";
import { PHONES, call, login, mustSave, readyItem } from "../api/helpers";
import { DEFAULT_WEBSITE } from "../../src/lib/website";

const SMALL = { viewport: { width: 320, height: 640 } };
const LONG = "Gebremariam Woldemichael Haileselassie Tekle";
const ADDRESS = "Behind the big stadium, next to the old bus station, second floor, door 14, Bole road";

const tooWide = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const box = async (l: ReturnType<Page["locator"]>) => (await l.boundingBox())!;
const smallPhone = (b: Browser, phone: string) => loginAs(b, phone, undefined, SMALL);
const cleanSite = () =>
  testDb.setting.deleteMany({ where: { key: { in: ["website", "_websiteDraft", "_websiteBefore"] } } });
const publishSite = async (texts: Record<string, string>) => {
  const sa = await login(PHONES.superAdmin);
  expect((await call(sa, "PUT", "/website", { ...DEFAULT_WEBSITE, texts })).status).toBe(200);
  expect((await call(sa, "POST", "/website/publish")).status).toBe(200);
};
test.beforeEach(cleanSite);
test.afterAll(cleanSite);

test("receipt: a long branch address does not make the QR code smaller", async ({ browser }) => {
  const item = await mustSave(await login(PHONES.boleCounter));
  const { destBranch } = await testDb.shipment.findUniqueOrThrow({
    where: { id: item.id },
    select: { destBranch: { select: { id: true, address: true } } },
  });
  await testDb.branch.update({ where: { id: destBranch.id }, data: { address: ADDRESS } });
  try {
    const p = await loginAs(browser, PHONES.boleCounter);
    await p.goto(`/print/${item.id}`);
    const qr = await box(p.locator(".h-20.w-20").first());
    // 80, but Firefox measures 79.99997. With the bug it was about 46.
    expect(qr.width).toBeGreaterThan(79);
    expect(Math.abs(qr.width - qr.height)).toBeLessThan(1);
  } finally {
    await testDb.branch.update({ where: { id: destBranch.id }, data: { address: destBranch.address } });
  }
});

test("very small phone: Settings, pick up and the shipment fit, and names are not cut", async ({ browser }) => {
  const item = await readyItem({ extra: { receiver: { phone: "0913778899", name: LONG } } });
  const sa = await smallPhone(browser, PHONES.superAdmin);
  await sa.goto("/settings");
  await expect(sa.getByRole("heading", { name: "Settings" }).first()).toBeVisible();
  expect(await tooWide(sa)).toBeLessThanOrEqual(0);

  await sa.goto(`/shipments?open=${item.id}`);
  const callLink = sa.getByRole("link", { name: `Call ${LONG}` });
  const number = sa.getByText("+251913778899", { exact: true }).first();
  await expect(callLink).toBeVisible();
  const [c, n] = [await box(callLink), await box(number)];
  // Under the number, or at its right: never on it.
  expect(c.y >= n.y + n.height || c.x >= n.x + n.width).toBe(true);

  const p = await smallPhone(browser, PHONES.direCounter);
  await p.goto("/pickup");
  const name = p.getByText(LONG, { exact: true }).first();
  await expect(name).toBeVisible();
  expect(await name.evaluate((e) => e.scrollWidth <= e.clientWidth || getComputedStyle(e).display === "inline")).toBe(
    true,
  );
  expect(await tooWide(p)).toBeLessThanOrEqual(0);
});

test("a very long name does not make a row of the shipments list tall", async ({ browser }) => {
  const item = await mustSave(await login(PHONES.boleCounter), {
    extra: { receiver: { phone: "0913778800", name: `${LONG} ${LONG}`.slice(0, 80) } },
  });
  const p = await loginAs(browser, PHONES.owner, undefined, { viewport: { width: 1366, height: 768 } });
  await p.goto(`/shipments?q=${item.code}`);
  const row = p.getByRole("row").filter({ hasText: item.code });
  await expect(row).toBeVisible();
  expect((await box(row)).height).toBeLessThan(110);
});

test("landing page editor: a long title fits on a phone, and Publish stays on the screen", async ({ browser }) => {
  const sa = await smallPhone(browser, PHONES.superAdmin);
  await sa.goto("/website");
  await sa.getByRole("button", { name: "Add your own part" }).click();
  await sa.getByLabel("Title").fill("We now have a new big office in Juba and it is open every day");
  await expect(sa.getByText("Saved. Customers do not see it yet.")).toBeVisible();
  expect(await tooWide(sa)).toBeLessThanOrEqual(0);
  await sa.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(sa.getByRole("button", { name: "Publish" })).toBeInViewport({ ratio: 1 });
  await expect(sa.getByRole("link", { name: "Open the website" })).toBeInViewport({ ratio: 1 });
});

test("landing page editor: the preview goes to a new part, and a wrong color gets a clear message", async ({
  browser,
}) => {
  const sa = await loginAs(browser, PHONES.superAdmin);
  await sa.goto("/website");
  const page = sa.frameLocator("iframe[title='Preview of the landing page']");
  const code = sa.getByLabel("Main color: code").or(sa.locator("fieldset input:not([type=color])")).first();
  await code.fill("ffbf00");
  await expect(page.locator(".site")).toHaveAttribute("style", /--sun:\s*#ffbf00/);
  await code.fill("yellow");
  await code.blur();
  await expect(code).toHaveValue("yellow");
  await expect(sa.getByText("Type a color like #ffee00, or pick one.")).toBeVisible();
  await sa.getByRole("button", { name: "Gold" }).first().click();
  await expect(sa.getByText("Type a color like #ffee00, or pick one.")).toHaveCount(0);

  // Only a title, no picture: before, the preview stayed at the top.
  await sa.getByRole("button", { name: "Add your own part" }).click();
  await sa.getByLabel("Title").fill("New office in Juba");
  await expect(page.getByRole("heading", { name: "New office in Juba" })).toBeInViewport();
});

test("website on a very small phone: a very long word and the sticker stay on the screen", async ({ browser }) => {
  const word = "Internationalairfreightcompanyofethiopia";
  await publishSite({ "top.title": word });
  const ctx = await browser.newContext(SMALL);
  const p = await ctx.newPage();
  await p.goto("/");
  await expect(p.getByRole("heading", { level: 1 })).toHaveText(word);
  for (const l of [p.getByRole("heading", { level: 1 }), p.locator(".stick .ro > *").last()]) {
    const b = await box(l);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(320);
  }
});

test("a wrong web address: customers stay on the website, staff see the staff page", async ({ browser, page }) => {
  const r = await page.goto("/no-such-page/at-all");
  expect(r!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "We cannot find this page" })).toBeVisible();
  await expect(page.locator(".site header")).toBeVisible();
  await page.getByRole("link", { name: "Go to the home page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const staff = await loginAs(browser, PHONES.boleCounter);
  expect((await staff.goto("/no-such-page"))!.status()).toBe(404);
  await expect(staff.getByRole("heading", { name: "We cannot find this page" })).toBeVisible();
  await expect(staff.locator(".site")).toHaveCount(0);
});

test("Settings: an old error goes away after a good save", async ({ browser }) => {
  const sa = await loginAs(browser, PHONES.superAdmin);
  await sa.goto("/settings?tab=tags");
  await sa.getByRole("button", { name: "Add tag" }).click();
  const w = sa.getByRole("dialog");
  await w.getByLabel("Name").fill("Clothes");
  await w.getByRole("button", { name: "Save" }).click();
  const old = sa.locator("[aria-live=polite] .bg-red-600");
  await expect(old).toBeVisible();
  await w.getByLabel("Name").fill(`Tag ${Date.now()}`);
  await w.getByRole("button", { name: "Save" }).click();
  // The next check must be quicker than the 6 seconds after which an error goes away by itself.
  await expect(sa.getByText("Saved.", { exact: true })).toBeVisible();
  await expect(old).toHaveCount(0, { timeout: 1000 });
});
