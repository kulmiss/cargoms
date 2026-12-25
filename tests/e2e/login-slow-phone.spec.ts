// On a slow phone the login page shows before its code is there. A press on "Log in" in that moment opened the page
// again, empty. Now the button waits, and the typed text stays.
import { test, expect } from "./fixtures";
import { PASSWORD } from "./helpers";

test("log in on slow internet: typed before the page is ready @phone", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  let letCodeIn = () => {};
  const wait = new Promise<void>((done) => (letCodeIn = done));
  await page.route(/\/_next\/static\/.*\.js/, async (r) => {
    await wait;
    await r.continue();
  });
  await page.goto("/login", { waitUntil: "commit" });
  const phone = page.getByPlaceholder("0911 223 344");
  await phone.fill("0911000011");
  await page.locator("input[type=password]").fill(PASSWORD);
  const button = page.getByRole("button", { name: "Log in" });
  await expect(button).toBeDisabled();
  letCodeIn();
  await expect(button).toBeEnabled();
  await expect(phone).toHaveValue("0911000011");
  await button.click();
  await expect(page).not.toHaveURL(/\/login/);
});
