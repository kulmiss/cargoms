// Login as each role, and check that a role cannot open the pages of another role.
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers";

const ROLES = [
  { who: "super admin", phone: "+251900000000", sees: ["Feature Switches", "Prices", "Workers"], notSees: [] as string[] },
  { who: "owner", phone: "0911000001", sees: ["Prices", "Workers", "Reports"], notSees: ["Feature Switches"] },
  { who: "branch manager", phone: "0911000010", sees: ["Flight batches", "Money check", "Workers"], notSees: ["Prices", "Settings", "Feature Switches"] },
  { who: "counter worker", phone: "0911000011", sees: ["New shipment", "Pick up", "Scan"], notSees: ["Money check", "Workers", "Prices", "Reports"] },
  { who: "driver", phone: "0911000060", sees: ["My trips", "Scan"], notSees: ["New shipment", "Shipments", "Customers", "Prices", "Money check"] },
];

for (const r of ROLES) {
  test(`${r.who} can log in and sees only their menu`, async ({ browser }) => {
    const page = await loginAs(browser, r.phone);
    const menu = page.getByRole("navigation");
    for (const s of r.sees) await expect(menu.getByRole("link", { name: s, exact: true })).toBeVisible();
    for (const s of r.notSees) await expect(menu.getByRole("link", { name: s, exact: true })).toHaveCount(0);
  });
}

const BLOCKED = [
  { who: "driver", phone: "0911000060", pages: ["/prices", "/workers", "/shipments", "/money-check", "/customers", "/settings"] },
  { who: "counter worker", phone: "0911000011", pages: ["/prices", "/workers", "/money-check", "/reports", "/features", "/roles"] },
  { who: "branch manager", phone: "0911000010", pages: ["/prices", "/settings", "/features", "/watchdog"] },
];

for (const b of BLOCKED) {
  test(`${b.who} typing the address of another role's page sees "not allowed"`, async ({ browser }) => {
    const page = await loginAs(browser, b.phone);
    for (const path of b.pages) {
      await page.goto(path);
      await expect(page.getByText("You are not allowed to open this page."), path).toBeVisible();
      await expect(page.locator("main table"), path).toHaveCount(0);
    }
  });
}

test("wrong password shows a clear message, 5 wrong passwords show the lock time", async ({ page }) => {
  await page.goto("/login");
  const phone = "+251911000015"; // Merkato manager (not used by other tests)
  for (let i = 0; i < 5; i++) {
    await page.getByPlaceholder("0911 223 344").fill(phone);
    await page.locator("input[type=password]").fill("wrong-" + i);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText(i < 4 ? /tries left/ : /locked for 15 minutes/)).toBeVisible();
  }
});
