// Settings > Branding > Company name shows in the browser tab and on the help page. No fixed "CargoMS".
import { test, expect } from "@playwright/test";
import { call, login, PHONES } from "../api/helpers";
import { loginAs } from "./helpers";

test("the company name from the settings shows on the pages", async ({ browser }) => {
  const o = await login(PHONES.superAdmin);
  const before = (await call(o, "GET", "/settings")).data.settings.branding;
  await call(o, "PATCH", "/settings", { branding: { ...before, name: "Sky Cargo" } });
  await new Promise((r) => setTimeout(r, 5500)); // the settings are kept for 5 seconds
  try {
    const p = await loginAs(browser, PHONES.boleCounter);
    await p.goto("/help");
    await expect(p.getByText("What is Sky Cargo?")).toBeVisible();
    await expect(p).toHaveTitle(/Sky Cargo/);
    expect(await p.locator("body").innerText()).not.toMatch(/cargo\s*ms/i);
  } finally {
    await call(o, "PATCH", "/settings", { branding: before });
  }
});
