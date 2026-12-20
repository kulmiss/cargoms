// "Online now": the owner sees who is logged in. The list updates by itself, silently.
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers";
import { call, login, PHONES, branch } from "../api/helpers";
import type { Role } from "../api/types";

/** A counter kept on the page: how many times the list blinked. */
type Blinks = { __blinks: number };
test.setTimeout(90_000); // the authenticator code can need up to 30 seconds to change

// Each test uses its own new worker, so logging out never touches the logins of other tests.
async function newWorker(name: string) {
  const sa = await login(PHONES.superAdmin);
  const roleId = (await call(sa, "GET", "/roles")).data.roles.find((r: Role) => r.key === "counter_worker").id;
  const phone = "09" + String(Date.now()).slice(-8);
  const r = await call(sa, "POST", "/users", {
    name: `${name} ${phone.slice(-4)}`,
    phone,
    password: "right-pass",
    roleId,
    branchId: (await branch("Bole")).id,
  });
  if (r.status !== 200) throw new Error(JSON.stringify(r.data));
  return { name: r.data.user.name as string, phone };
}

test("owner sees who is online, and the list updates by itself without blinking @phone", async ({ browser }) => {
  const w = await newWorker("Online Test");
  const owner = await loginAs(browser, "0911000001");
  await owner.clock.install();
  await owner.goto("/workers/online");
  await expect(owner.getByRole("heading", { name: "Online now" })).toBeVisible();
  await expect(owner.getByText("(you)").filter({ visible: true }).first()).toBeVisible();

  // Watch the page: a loading box (skeleton) or an empty list must never show during the refresh.
  await owner.evaluate(() => {
    (window as unknown as Blinks).__blinks = 0;
    new MutationObserver(() => {
      if (document.querySelector("main .animate-pulse") || document.body.innerText.includes("Nobody is logged in"))
        (window as unknown as Blinks).__blinks++;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  const scrollBefore = await owner.evaluate(() => window.scrollY);

  // A worker logs in AFTER the page was opened.
  const worker = await loginAs(browser, w.phone, "right-pass");
  await expect(owner.getByText(w.name).filter({ visible: true })).toHaveCount(0);
  // 30 seconds later the list has them, with no reload of the page.
  const refreshed = owner.waitForResponse((r) => r.url().includes("/api/v1/sessions/online"));
  await owner.clock.fastForward(31_000);
  await refreshed;
  await expect(owner.getByText(w.name).filter({ visible: true }).first()).toBeVisible();
  await expect(owner.getByText("Online now", { exact: true }).nth(1)).toBeVisible();
  expect(await owner.evaluate(() => (window as unknown as Blinks).__blinks)).toBe(0);
  expect(await owner.evaluate(() => window.scrollY)).toBe(scrollBefore);
  await worker.context().close();
});

test("owner logs a worker out of one device from Online now", async ({ browser }) => {
  const w = await newWorker("Logout Test");
  const worker = await loginAs(browser, w.phone, "right-pass");
  const owner = await loginAs(browser, "0911000001");
  await owner.goto("/workers/online");
  const row = owner
    .locator("tr", { hasText: w.name })
    .filter({ has: owner.getByRole("button", { name: "Log out" }) })
    .first();
  await row.getByRole("button", { name: "Log out" }).click();
  await owner.getByRole("button", { name: "Yes, log out" }).click();
  await expect(owner.getByText("is logged out of this device")).toBeVisible();
  // The worker's next click sends them to the login page.
  await worker.goto("/");
  await expect(worker).toHaveURL(/\/login/);
});
