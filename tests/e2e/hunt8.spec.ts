// Round 8: weak spots found in the screens. Each test failed BEFORE its fix (see bug-hunt/evidence/R8-*).
import { test, expect } from "@playwright/test";
import { loginAs, uniquePhone } from "./helpers";
import { login, call, PHONES } from "../api/helpers";

test("R8-3 Ctrl+Enter pressed twice very fast (key held down) makes only ONE item", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  const sender = uniquePhone("0916");
  await page.goto("/shipments/new");
  await page.getByRole("combobox", { name: "Pickup city" }).selectOption({ label: "Dire Dawa (DIR)" });
  await page.getByRole("combobox", { name: "Pickup branch" }).selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  const names = page.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(sender);
  await names.nth(0).fill("Fast Sender");
  await phones.nth(1).fill(uniquePhone("0917"));
  await names.nth(1).fill("Fast Receiver");
  await page.getByPlaceholder(/What is inside/).fill("Books");
  // Two key presses in the same moment, like a held-down key repeating.
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++) window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }));
  });
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.waitForTimeout(1500);
  const t = await login(PHONES.boleCounter);
  const found = await call(t, "GET", `/shipments?q=${sender.slice(1)}`);
  expect(found.data.shipments).toHaveLength(1);
});

test("R13-1 every box field and the money check filters have a name (screen readers say what they are)", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await expect(page.getByRole("combobox", { name: "Box 1: category" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Box 1: what is inside" })).toBeVisible();
  const m = await loginAs(browser, "0911000010");
  await m.goto("/money-check");
  await expect(m.getByLabel("Day")).toBeVisible();
});

// Round 18: in dark mode, gray small text and blue item codes were too dark to read
// (contrast 2.8 to 3.4; the rule is at least 4.5).
test("R18-1 dark mode: gray text and blue item codes are easy to read", async ({ browser }) => {
  const page = await loginAs(browser, "0911000001");
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto("/shipments");
  await expect(page.locator("tbody .text-brand").first()).toBeVisible();
  const ratios = await page.evaluate(() => {
    // The browser can give colors in many forms, so we paint one dot and read it back.
    const ctx = document.createElement("canvas").getContext("2d")!;
    const lum = (c: string) => {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bgOf = (el: Element | null): string => {
      for (; el; el = el.parentElement) { const b = getComputedStyle(el).backgroundColor; if (b && !b.endsWith(", 0)") && b !== "transparent") return b; }
      return "rgb(0, 0, 0)";
    };
    const ratio = (el: Element) => { const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
    const code = document.querySelector("tbody .text-brand")!;
    const search = [...document.querySelectorAll("span")].find((s) => s.textContent === "Search...")!;
    return { code: ratio(code), search: ratio(search) };
  });
  expect(ratios.code).toBeGreaterThanOrEqual(4.5);
  expect(ratios.search).toBeGreaterThanOrEqual(4.5);
});
