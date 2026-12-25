import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("numbers with a comma are saved right, and a wrong number is not saved", async ({ browser }) => {
  const page = await loginAs(browser, "0911000010");
  const sent: { boxes: { declaredValue: number; weightKg: number | null }[] }[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/v1/shipments")) sent.push(r.postDataJSON());
  });
  await page.goto("/shipments/new");
  await page.getByRole("combobox", { name: "Pickup city" }).selectOption({ label: "Dire Dawa (DIR)" });
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const tel = page.locator("input[inputmode=tel]");
  await tel.nth(0).fill("0912345611");
  await tel.nth(1).fill("0912345622");
  await page.getByLabel("Full name").nth(0).fill("Comma Sender");
  await page.getByLabel("Full name").nth(1).fill("Comma Receiver");
  await page.getByPlaceholder(/What is inside/).fill("Clothes");
  await page.getByPlaceholder(/Weight kg/).fill("abc");
  await page.getByPlaceholder("Value (what it is worth)").fill("1,000");
  await expect(page.getByText(/Please type a clear number/).first()).toBeVisible();
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText(/Box 1, weight or value/).first()).toBeVisible();
  expect(sent).toHaveLength(0);
  await page.getByPlaceholder(/Weight kg/).fill("12,5");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText("Shipment saved")).toBeVisible();
  expect(sent[0].boxes[0]).toMatchObject({ declaredValue: 1000, weightKg: 12.5 });
});

test("new items are checked while the worker looks at another tab", async ({ browser }) => {
  const page = await loginAs(browser, "0911000021");
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { get: () => true });
    Object.defineProperty(document, "visibilityState", { get: () => "hidden" });
  });
  // Count from before the page opens: the first check can be sent while the page still loads.
  const checks: string[] = [];
  page.on("request", (x) => {
    if (x.url().includes("/incoming/ids")) checks.push(x.headers()["x-background"] ?? "");
  });
  await page.goto("/");
  // One check at once, and the next one 30 seconds later.
  await expect.poll(() => checks.length, { timeout: 45_000 }).toBeGreaterThanOrEqual(2);
  expect(new Set(checks)).toEqual(new Set(["1"]));
});

test("Batches and Prices fit on a small phone", async ({ browser }) => {
  const page = await loginAs(browser, "0911000001");
  await page.setViewportSize({ width: 375, height: 740 });
  for (const [u, ready] of [
    ["/batches", "Make batch"],
    ["/prices", "Save prices"],
  ]) {
    await page.goto(u);
    await expect(page.getByRole("button", { name: ready }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), u).toBeLessThanOrEqual(0);
  }
});
