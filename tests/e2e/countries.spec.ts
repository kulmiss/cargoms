// The super admin finds a country in the full list with the search box, adds it, and changes it.
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { call, login, PHONES } from "../api/helpers";

const SHOTS = process.env.COUNTRY_SHOTS; // folder for pictures (only when asked)

test("add a country with the search box, then change it", async ({ browser }) => {
  // Each browser needs a country that is not added yet.
  const sa = await login(PHONES.superAdmin);
  const { countries } = (await call(sa, "GET", "/countries")).data as { countries: { name: string }[] };
  const [name, code] = [
    ["Portugal", "351"],
    ["Türkiye (Turkey)", "90"],
    ["Greece", "30"],
    ["Norway", "47"],
    ["Peru", "51"],
    ["Cuba", "53"],
    ["Nepal", "977"],
    ["Malta", "356"],
    ["Latvia", "371"],
    ["Fiji", "679"],
    ["Chad", "235"],
    ["Mali", "223"],
  ].find(([n]) => !countries.some((c) => c.name === n))!;

  const page = await loginAs(browser, PHONES.superAdmin);
  await page.goto("/places?tab=countries");
  await page.getByRole("button", { name: "Add country" }).click();
  const box = page.getByRole("dialog");
  await expect(box.getByRole("button", { name: "Save" })).toBeDisabled();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-list.png` });
  // Small letters and no marks find it too.
  await box.getByLabel("Pick a country").fill(name.slice(0, 5).toLowerCase().replace("ü", "u"));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-search.png` });
  await box.getByRole("button", { name }).click();
  await expect(box.getByLabel("Phone code")).toHaveValue(`+${code}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/3-add.png` });
  await box.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Country added.")).toBeVisible();

  await page.getByRole("button", { name: `Change ${name}` }).click();
  await box.getByLabel("Numbers after the code").fill("many");
  await box.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/write one number, like 9/)).toBeVisible();
  await box.getByLabel("Numbers after the code").fill("9-11");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/4-change.png` });
  await box.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Country saved.")).toBeVisible();
  await expect(page.getByRole("cell", { name: `+${code} + 9 to 11 numbers` })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/5-table.png` });
});
