// The Help page: everyone sees the general help, plus only the help for their own role.
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers";
test.setTimeout(90_000);

const CASES = [
  {
    who: "counter worker",
    phone: "0911000011",
    sees: ["Save a new shipment", "Give the boxes to the receiver"],
    notSees: ["Prices", "Daily money check", "My trips"],
  },
  {
    who: "branch manager",
    phone: "0911000010",
    sees: ["Make a flight batch", "Daily money check"],
    notSees: ["Prices", "Settings", "My trips"],
  },
  {
    who: "driver",
    phone: "0911000060",
    sees: ["My trips", "Scanning at the airport"],
    notSees: ["Save a new shipment", "Daily money check", "Prices"],
  },
];

for (const c of CASES) {
  test(`${c.who} sees the general help and only the help for their role`, async ({ browser }) => {
    const page = await loginAs(browser, c.phone);
    await page.goto("/help");
    await expect(page.getByRole("heading", { name: "Help", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "For everyone" })).toBeVisible();
    await expect(page.getByText("Log in and log out")).toBeVisible();
    for (const s of c.sees) await expect(page.locator("summary").getByText(s, { exact: true })).toBeVisible();
    for (const s of c.notSees) await expect(page.locator("summary").getByText(s, { exact: true })).toHaveCount(0);
  });
}

test("help search finds a topic and opens it @phone", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await page.goto("/help");
  await page.getByPlaceholder(/Search the help/).fill("forgot password");
  await expect(page.locator("summary").getByText("Log in and log out", { exact: true })).toBeVisible();
  await expect(page.getByText("Send me a code", { exact: false })).toBeVisible();
  await expect(page.locator("summary").getByText("Save a new shipment", { exact: true })).toHaveCount(0);
});
