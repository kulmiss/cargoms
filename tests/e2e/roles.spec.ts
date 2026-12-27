// Login as each role, and check that a role cannot open the pages of another role.
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import type { Role } from "../api/types";
test.setTimeout(90_000); // the authenticator code can need up to 30 seconds to change

const ROLES = [
  {
    who: "super admin",
    phone: "+251900000000",
    sees: ["Feature Switches", "Prices", "Workers"],
    notSees: [] as string[],
  },
  { who: "owner", phone: "0911000001", sees: ["Prices", "Workers", "Reports"], notSees: ["Feature Switches"] },
  {
    who: "branch manager",
    phone: "0911000010",
    sees: ["Flight batches", "Money check", "Workers"],
    notSees: ["Prices", "Settings", "Feature Switches"],
  },
  {
    who: "counter worker",
    phone: "0911000011",
    sees: ["New shipment", "Pick up", "Scan"],
    notSees: ["Money check", "Workers", "Prices", "Reports"],
  },
  {
    who: "driver",
    phone: "0911000060",
    sees: ["My trips", "Scan"],
    notSees: ["New shipment", "Shipments", "Customers", "Prices", "Money check"],
  },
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
  {
    who: "driver",
    phone: "0911000060",
    pages: ["/prices", "/workers", "/shipments", "/money-check", "/customers", "/settings"],
  },
  {
    who: "counter worker",
    phone: "0911000011",
    pages: ["/prices", "/workers", "/money-check", "/reports", "/features", "/roles"],
  },
  {
    who: "branch manager",
    phone: "0911000010",
    pages: ["/prices", "/settings", "/features", "/watchdog", "/workers/online"],
  },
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

test("wrong password shows a clear message (without saying if the phone has an account), 5 wrong passwords show the lock time", async ({
  page,
}, info) => {
  // This test locks the account for 1 hour, so each browser uses its own user
  // (none of them is used by other tests). It also comes from its own address, like
  // Caddy would send: the app blocks an address after 10 wrong passwords, and all
  // browsers here share one address, so they would block each other's logins.
  const phones: Record<string, string> = { firefox: "+251911000030", safari: "+251911000040", iphone: "+251911000050" };
  const phone = phones[info.project.name] ?? "+251911000015"; // Merkato manager
  const n = Object.keys(phones).indexOf(info.project.name) + 2;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.99.0.${n}` });
  await page.goto("/login");
  for (let i = 0; i < 5; i++) {
    await page.getByPlaceholder("0911 223 344").fill(phone);
    await page.locator("input[type=password]").fill("wrong-" + i);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText(i < 4 ? /Wrong phone number or password/ : /locked for 1 hour/)).toBeVisible();
  }
});

test("new owner: sets up the authenticator app, sees backup codes, then logs in", async ({ page }) => {
  // The super admin makes a new owner (through the API, to keep the test short).
  const { login, call, branch, freshCode, PHONES } = await import("../api/helpers");
  const sa = await login(PHONES.superAdmin);
  const roles = (await call(sa, "GET", "/roles")).data.roles;
  const phone = "+2519" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const made = await call(sa, "POST", "/users", {
    name: "New Owner",
    phone,
    password: "owner-pass-1",
    roleId: roles.find((r: Role) => r.key === "owner").id,
    branchId: (await branch("Bole")).id,
  });
  expect(made.status).toBe(200);

  await page.goto("/login");
  await page.getByPlaceholder("0911 223 344").fill(phone);
  await page.locator("input[type=password]").fill("owner-pass-1");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Set up your app" })).toBeVisible();
  await expect(page.getByAltText("QR code for the authenticator app")).toBeVisible();
  await page.screenshot({ path: "test-results/two-step-setup.png" });
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();

  await page.getByPlaceholder("123456").fill("000000");
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText(/Wrong code/)).toBeVisible();

  await page.getByPlaceholder("123456").fill(await freshCode(phone, secret));
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByRole("heading", { name: "Your app is on" })).toBeVisible();
  await expect(page.getByTestId("backup-codes").locator("span")).toHaveCount(10);
  await page.screenshot({ path: "test-results/two-step-backup-codes.png" });
  await page.getByRole("button", { name: "I saved them. Continue" }).click();
  await expect(page.getByRole("navigation")).toBeVisible();
});

// Round 7: with the keyboard, Tab goes from the phone straight to the password (not to "Forgot password?").
test("login page: Tab from phone goes to password", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Phone number").click();
  await page.keyboard.press("Tab");
  await expect(page.locator("#login-password")).toBeFocused();
  // "Forgot password?" can still be reached with the keyboard.
  await expect(page.getByRole("link", { name: "Forgot password?" })).toBeVisible();
});

test("Settings > Messages (Twilio): the super admin sees it, the owner does not", async ({ browser }) => {
  const sa = await loginAs(browser, "+251900000000");
  await sa.goto("/settings");
  await sa.getByRole("tab", { name: "Messages (Twilio)" }).click();
  await expect(sa.getByText("Account SID", { exact: true })).toBeVisible();
  await expect(sa.getByRole("button", { name: "Save Twilio keys" })).toBeVisible();
  // The token is hidden until the eye button is pressed.
  const token = sa.locator("input[autocomplete=new-password]");
  await expect(token).toHaveAttribute("type", "password");
  await sa.getByRole("button", { name: "Show the token" }).click();
  await expect(token).toHaveAttribute("type", "text");
  // S3-2: the saved token is never sent to the browser. The box is empty and says that a token is saved.
  await expect(token).toHaveValue("");
  await expect(token).toHaveAttribute("placeholder", "Saved (hidden)");
  await expect(sa.getByText("A token is saved. It is never shown again.", { exact: false })).toBeVisible();
  expect(await sa.content()).not.toContain("test-token");
  const owner = await loginAs(browser, "0911000001");
  await owner.goto("/settings");
  await expect(owner.getByRole("tab", { name: "Login safety" })).toBeVisible();
  await expect(owner.getByRole("tab", { name: "Messages (Twilio)" })).toHaveCount(0);
});

test("Settings > Telegram: the super admin sees it, the owner does not", async ({ browser }) => {
  const sa = await loginAs(browser, "+251900000000");
  await sa.goto("/settings");
  await sa.getByRole("tab", { name: "Telegram", exact: true }).click();
  await expect(sa.getByRole("button", { name: "Save Telegram" })).toBeVisible();
  // The bot of the test server comes from the .env file. Its token is never sent to the browser.
  await expect(sa.getByText("Now the bot comes from the .env file.", { exact: false })).toBeVisible();
  expect(await sa.content()).not.toContain("test-bot");
  await sa.getByPlaceholder("123456789", { exact: true }).fill("987654");
  await sa.getByRole("button", { name: "Add number" }).click();
  await expect(sa.getByRole("button", { name: "Remove 987654" })).toBeVisible();
  const owner = await loginAs(browser, "0911000001");
  await owner.goto("/settings");
  await expect(owner.getByRole("tab", { name: "Login safety" })).toBeVisible();
  await expect(owner.getByRole("tab", { name: "Telegram", exact: true })).toHaveCount(0);
});

test("Settings > Driver phone alerts: only the super admin sees it, and wrong text is refused", async ({ browser }) => {
  const sa = await loginAs(browser, "+251900000000");
  await sa.goto("/settings?tab=phones");
  await expect(sa.getByText("Phone alerts are not set up yet.")).toBeVisible();
  await sa.getByLabel("Firebase key").fill("hello");
  await sa.getByRole("button", { name: "Save the key" }).click();
  await expect(sa.getByText("This is not the key file from Firebase.", { exact: false })).toBeVisible();
  const owner = await loginAs(browser, "0911000001");
  await owner.goto("/settings?tab=phones");
  await expect(owner.getByRole("tab", { name: "Login safety" })).toBeVisible();
  await expect(owner.getByRole("tab", { name: "Driver phone alerts" })).toHaveCount(0);
});

test("R28-12 when 'Password reset by SMS' is off, the login page has no 'Forgot password?' link", async ({ page }) => {
  const { login, call, PHONES } = await import("../api/helpers");
  const sa = await login(PHONES.superAdmin);
  const set = (enabled: boolean) => call(sa, "POST", "/features", { key: "reset_sms", enabled, confirm: true });
  expect((await set(false)).status).toBe(200);
  try {
    await page.goto("/login");
    await expect(page.getByText("Forgot password? Ask your manager.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Forgot password?" })).toHaveCount(0);
    // The address still works by hand, but no code is sent.
    expect((await call(null, "POST", "/auth/forgot", { phone: PHONES.boleCounter })).status).toBe(400);
  } finally {
    await set(true);
  }
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Forgot password?" })).toBeVisible();
});

test("Feature Switches: the search box shows only the features with the typed words", async ({ browser }) => {
  const page = await loginAs(browser, "+251900000000");
  await page.goto("/features");
  const search = page.getByRole("searchbox", { name: "Search features" });
  await search.fill("password sms");
  await expect(page.getByText("Password reset by SMS", { exact: true })).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(1);
  await search.fill("zzzz no such thing");
  await expect(page.getByText("No feature has these words. Try other words.")).toBeVisible();
  await search.fill("");
  expect(await page.getByRole("switch").count()).toBeGreaterThan(5);
});
