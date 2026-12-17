// "Online now": the owner sees who is logged in. The list updates by itself, silently.
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers";
import { testDb } from "../api/db";
test.setTimeout(90_000); // the authenticator code can need up to 30 seconds to change
const WORKER = "Fatuma Ali"; // Dire Dawa counter worker (demo data)

test("owner sees who is online, and the list updates by itself without blinking @phone", async ({ browser }) => {
  // Start with the Dire Dawa counter worker logged out everywhere.
  await testDb.session.deleteMany({ where: { user: { phone: "+251911000021" } } });
  const owner = await loginAs(browser, "0911000001");
  await owner.clock.install();
  await owner.goto("/workers/online");
  await expect(owner.getByRole("heading", { name: "Online now" })).toBeVisible();
  await expect(owner.getByText("(you)").filter({ visible: true }).first()).toBeVisible();

  // Watch the page: a loading box (skeleton) or an empty list must never show during the refresh.
  await owner.evaluate(() => {
    (window as any).__blinks = 0;
    new MutationObserver(() => {
      if (document.querySelector("main .animate-pulse") || document.body.innerText.includes("Nobody is logged in")) (window as any).__blinks++;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  const scrollBefore = await owner.evaluate(() => window.scrollY);

  // A worker logs in AFTER the page was opened.
  const worker = await loginAs(browser, "0911000021"); // Dire Dawa counter worker
  await expect(owner.getByText(WORKER).filter({ visible: true })).toHaveCount(0);
  // 30 seconds later the list has them, with no reload of the page.
  const refreshed = owner.waitForResponse((r) => r.url().includes("/api/v1/sessions/online"));
  await owner.clock.fastForward(31_000);
  await refreshed;
  await expect(owner.getByText(WORKER).filter({ visible: true }).first()).toBeVisible();
  await expect(owner.getByText("Online now", { exact: true }).nth(1)).toBeVisible();
  expect(await owner.evaluate(() => (window as any).__blinks)).toBe(0);
  expect(await owner.evaluate(() => window.scrollY)).toBe(scrollBefore);
  await worker.context().close();
});

test("owner logs a worker out of one device from Online now", async ({ browser }) => {
  const worker = await loginAs(browser, "0911000014"); // Piassa counter worker
  const owner = await loginAs(browser, "0911000001");
  await owner.goto("/workers/online");
  const row = owner.locator("tr", { hasText: "Yonas Bekele" }).filter({ has: owner.getByRole("button", { name: "Log out" }) }).first();
  await row.getByRole("button", { name: "Log out" }).click();
  await owner.getByRole("button", { name: "Yes, log out" }).click();
  await expect(owner.getByText("is logged out of this device")).toBeVisible();
  // The worker's next click sends them to the login page.
  await worker.goto("/");
  await expect(worker).toHaveURL(/\/login/);
});
