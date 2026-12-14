import { expect, type Browser, type Page } from "@playwright/test";

export const PASSWORD = "demo1234";

/** Open a new browser window and log in. Each person gets their own window (own cookies). */
export async function loginAs(browser: Browser, phone: string, password = PASSWORD): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByPlaceholder("0911 223 344").fill(phone);
  await page.locator("input[type=password]").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

export function uniquePhone(prefix = "0912") {
  return prefix + String(Date.now()).slice(-6);
}
