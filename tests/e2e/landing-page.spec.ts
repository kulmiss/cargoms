import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { PHONES } from "../api/helpers";
import { testDb } from "../api/db";
import { loginAs } from "./helpers";

// The "Landing page" screen: the super admin changes the customer website.
const clean = () =>
  testDb.setting.deleteMany({ where: { key: { in: ["website", "_websiteDraft", "_websiteBefore"] } } });
test.beforeEach(clean);
test.afterAll(clean);

const preview = (page: Page) => page.frameLocator("iframe[title='Preview of the landing page']");
const DOT = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("the super admin changes a color, a text, the picture and a question, and customers see it after Publish", async ({
  browser,
  page: customer,
}) => {
  const sa = await loginAs(browser, PHONES.superAdmin);
  await sa.goto("/website");
  const publish = sa.getByRole("button", { name: "Publish" });
  await expect(sa.getByRole("status").getByText("Customers see this page now.")).toBeVisible();
  await expect(publish).toBeDisabled();

  await sa.getByRole("button", { name: "Gold" }).click();
  await expect(preview(sa).locator(".site")).toHaveAttribute("style", /--sun:\s*#ffbf00/);

  // A press on a part in the preview opens its boxes.
  await preview(sa).getByRole("heading", { level: 1 }).click();
  await sa.getByLabel("Title").fill("Boxes fly with {company}");
  await expect(preview(sa).getByRole("heading", { level: 1 })).toHaveText(/^Boxes fly with [^{]+$/);
  await sa.locator("input[type=file]").setInputFiles({ name: "top.png", mimeType: "image/png", buffer: DOT });
  await expect(preview(sa).locator("img.ground")).toBeVisible();

  await sa.getByRole("button", { name: "Common questions" }).click();
  await sa.getByRole("button", { name: "Remove question 1", exact: true }).click();
  await expect(preview(sa).getByText("How much does it cost?")).toHaveCount(0);
  await expect(sa.getByText("Saved. Customers do not see it yet.")).toBeVisible();

  await customer.goto("/");
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("Send a box to another city. We fly it.");
  await publish.click();
  await expect(sa.getByText("Published. Customers see the new page now.")).toBeVisible();
  await expect(publish).toBeDisabled();
  await customer.goto("/");
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText(/^Boxes fly with/);
  await expect(customer.locator("img.ground")).toBeVisible();
  await expect(customer.getByText("How much does it cost?")).toHaveCount(0);

  // An empty box brings the first text back.
  await sa.getByRole("button", { name: "Top of the page" }).click();
  await sa.getByLabel("Title").fill("");
  await expect(preview(sa).getByRole("heading", { level: 1 })).toHaveText("Send a box to another city. We fly it.");
});

test("a change is not lost when the super admin leaves the page at once, and a wrong word gets a clear message", async ({
  browser,
}) => {
  const sa = await loginAs(browser, PHONES.superAdmin);
  await sa.goto("/website");
  await sa.getByRole("button", { name: "End of the page" }).click();
  await sa.getByLabel("Title").fill("Send your box today");
  await sa.getByRole("link", { name: "Home", exact: true }).first().click();
  await expect(sa).not.toHaveURL(/website/);
  await sa.getByRole("link", { name: "Landing page" }).first().click();
  await sa.getByRole("button", { name: "End of the page" }).click();
  await expect(sa.getByLabel("Title")).toHaveValue("Send your box today");

  await sa.getByLabel("Title").fill("Hello {compani}");
  await expect(sa.getByText("The system does not know {compani}.").first()).toBeVisible();
  await expect(sa.getByText("Your last change is not saved.")).toBeVisible();
  await expect(sa.getByRole("button", { name: "Publish" })).toBeDisabled();
  await sa.getByLabel("Title").fill("Hello");
  await expect(sa.getByText("Saved. Customers do not see it yet.")).toBeVisible();
});

test("the super admin hides, moves and adds a part, and goes back to the last version", async ({
  browser,
  page: customer,
}) => {
  const sa = await loginAs(browser, PHONES.superAdmin);
  await sa.goto("/website");
  const parts = () =>
    preview(sa)
      .locator("[data-part]")
      .evaluateAll((l) => l.map((x) => x.getAttribute("data-part")));

  await sa.getByRole("button", { name: "Our cities" }).click();
  await sa.getByRole("button", { name: "Move up" }).click();
  await expect(sa.getByRole("button", { name: "Move up" })).toBeFocused();
  await expect.poll(parts).toEqual(["top", "tracking", "cities", "how", "why", "cannot", "help", "end"]);
  await sa.getByRole("switch", { name: "Customers see this part" }).click();
  await expect.poll(parts).toEqual(["top", "tracking", "how", "why", "cannot", "help", "end"]);
  // White and gray still take turns.
  const gray = () =>
    preview(sa)
      .locator(".band.grey")
      .evaluateAll((l) => l.map((x) => x.getAttribute("data-part")));
  await expect.poll(gray).toEqual(["why", "help"]);

  await sa.getByRole("button", { name: "Add your own part" }).click();
  await sa.getByLabel("Title").fill("New office in Juba");
  await sa.getByRole("textbox", { name: "Text" }).fill("Open every day.\nCome and see us.");
  await sa.locator("input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: DOT });
  await expect(preview(sa).getByRole("heading", { name: "New office in Juba" })).toBeInViewport();
  await expect(preview(sa).locator("img.photo")).toBeVisible();
  await sa.getByRole("button", { name: "Publish" }).click();
  await expect(sa.getByText("Published. Customers see the new page now.")).toBeVisible();
  await customer.goto("/");
  await expect(customer.getByRole("heading", { name: "New office in Juba" })).toBeVisible();
  await expect(customer.getByRole("heading", { name: "Our cities" })).toHaveCount(0);

  await sa.getByRole("button", { name: "Go back", exact: true }).click();
  await sa.getByRole("button", { name: "Go back to the last version" }).click();
  await sa.getByRole("dialog").getByRole("button", { name: "Go back", exact: true }).click();
  await expect(sa.getByText("Done. Customers see the last version now.")).toBeVisible();
  await expect.poll(parts).toEqual(["top", "tracking", "how", "cities", "why", "cannot", "help", "end"]);
  await customer.goto("/");
  await expect(customer.getByRole("heading", { name: "New office in Juba" })).toHaveCount(0);
  await expect(customer.getByRole("heading", { name: "Our cities" })).toBeVisible();
});

test("on a phone: change and preview have their own button @phone", async ({ browser }, info) => {
  const { viewport, userAgent, hasTouch, isMobile } = info.project.use;
  const sa = await loginAs(browser, PHONES.superAdmin, undefined, { viewport, userAgent, hasTouch, isMobile });
  await sa.goto("/website");
  if (viewport!.width < 1280) {
    await expect(sa.locator("iframe")).toBeHidden();
    await sa.getByRole("button", { name: "Preview", exact: true }).click();
  }
  await expect(preview(sa).getByRole("heading", { level: 1 })).toBeVisible();
  await preview(sa).getByRole("heading", { level: 1 }).click();
  await expect(sa.getByLabel("Title")).toBeVisible();
  expect(await sa.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("the owner does not see the page in the menu, and cannot open it", async ({ browser }) => {
  const owner = await loginAs(browser, PHONES.owner);
  await expect(owner.getByRole("link", { name: "Settings", exact: true }).first()).toBeVisible();
  await expect(owner.getByRole("link", { name: "Landing page" })).toHaveCount(0);
  await owner.goto("/website");
  await expect(owner.getByText("You are not allowed to open this page.")).toBeVisible();
});
