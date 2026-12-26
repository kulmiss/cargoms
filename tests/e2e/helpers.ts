import { expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { quickCode } from "../api/helpers";

export const PASSWORD = "demo1234";

/** Open a new browser window and log in. Each person gets their own window (own cookies). */
export async function loginAs(
  browser: Browser,
  phone: string,
  password = PASSWORD,
  options?: BrowserContextOptions,
): Promise<Page> {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByPlaceholder("0911 223 344").fill(phone);
  await page.locator("input[type=password]").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  // Owner and super admin: step 2, the code from the authenticator app.
  const codeStep = page.getByRole("heading", { name: "Type your code" });
  // Wait until we leave the login page OR the code step shows (on a phone the menu is hidden).
  await Promise.race([page.waitForURL((u) => !u.pathname.startsWith("/login")), codeStep.waitFor()]);
  if (await codeStep.isVisible()) {
    await page
      .getByPlaceholder("123456")
      .fill(await quickCode(phone.startsWith("+") ? phone : "+251" + phone.slice(1)));
    await page.getByRole("button", { name: "Log in" }).click();
  }
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

export function uniquePhone(prefix = "0912") {
  return prefix + String(Date.now()).slice(-6);
}

/** Slow internet: the page shows, but its code waits until the returned function is called. */
export async function slowCode(page: Page) {
  let letCodeIn = () => {};
  const wait = new Promise<void>((done) => (letCodeIn = done));
  await page.route(/\/_next\/static\/.*\.js/, async (r) => {
    await wait;
    await r.continue();
  });
  return letCodeIn;
}
