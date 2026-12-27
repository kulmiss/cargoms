// Bug fixes found in the screens (rounds 8 to 21): double Ctrl+Enter, field names for screen readers, dark mode colors, long words on paper.
// Each test failed BEFORE its fix. The code in each test name (like R23-1) is the bug-hunt round and bug number (evidence: bug-hunt/evidence/R8-*).
import { test, expect } from "./fixtures";
import { loginAs, uniquePhone } from "./helpers";
import { login, call, PHONES, readyItem } from "../api/helpers";

test("R8-3 Ctrl+Enter pressed twice very fast (key held down) makes only ONE item", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  const sender = uniquePhone("0916");
  await page.goto("/shipments/new");
  await page.getByRole("radio", { name: "Dire Dawa (DIR)" }).check();
  await page
    .getByRole("combobox", { name: "Pickup branch" })
    .selectOption({ label: "Dire Dawa Center — Kezira, main street" });
  const phones = page.getByRole("textbox", { name: /^Phone/ });
  const names = page.getByRole("textbox", { name: "Full name" });
  await phones.nth(0).fill(sender);
  await names.nth(0).fill("Fast Sender");
  await phones.nth(1).fill(uniquePhone("0917"));
  await names.nth(1).fill("Fast Receiver");
  await page.getByRole("checkbox", { name: "Other", exact: true }).check();
  // Two key presses in the same moment, like a held-down key repeating.
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++)
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }));
  });
  await expect(page.getByRole("heading", { name: "Shipment saved" })).toBeVisible();
  await page.waitForTimeout(1500);
  const t = await login(PHONES.boleCounter);
  const found = await call(t, "GET", `/shipments?q=${sender.slice(1)}`);
  expect(found.data.shipments).toHaveLength(1);
});

test("R13-1 every box field and the money check filters have a name (screen readers say what they are)", async ({
  browser,
}) => {
  const page = await loginAs(browser, "0911000011");
  await page.goto("/shipments/new");
  await expect(page.getByRole("combobox", { name: "Box 1: category" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Box 1: what is inside" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Box 1: more details" })).toBeVisible();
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
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bgOf = (el: Element | null): string => {
      for (; el; el = el.parentElement) {
        const b = getComputedStyle(el).backgroundColor;
        if (b && !b.endsWith(", 0)") && b !== "transparent") return b;
      }
      return "rgb(0, 0, 0)";
    };
    const ratio = (el: Element) => {
      const a = lum(getComputedStyle(el).color),
        b = lum(bgOf(el));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const code = document.querySelector("tbody .text-brand")!;
    const search = [...document.querySelectorAll("span")].find((s) => s.textContent === "Search...")!;
    return { code: ratio(code), search: ratio(search) };
  });
  expect(ratios.code).toBeGreaterThanOrEqual(4.5);
  expect(ratios.search).toBeGreaterThanOrEqual(4.5);
});

// Round 21: a very long word (no spaces) in a name or in "what is inside" went off the paper
// on the receipt and on the batch item list.
test("R21-1 long words stay on the paper (receipt and batch list)", async ({ browser }) => {
  test.setTimeout(120_000);
  const c = await login(PHONES.boleCounter);
  const { mustSave, call: api, branch } = await import("../api/helpers");
  const s = await mustSave(c, {
    boxes: 2,
    extra: { receiver: { phone: uniquePhone("0917"), name: "M".repeat(60) } },
    box: { description: "ልብስ " + "W".repeat(190) },
  });
  const fits = async (p: import("@playwright/test").Page, sel: string) =>
    p.evaluate((q) => {
      const box = document.querySelector(q) as HTMLElement;
      return { page: document.documentElement.scrollWidth <= innerWidth, box: box.scrollWidth <= box.clientWidth + 1 };
    }, sel);
  const page = await loginAs(browser, "0911000011");
  await page.goto(`/print/${s.id}`);
  await expect(page.getByText(s.code).first()).toBeVisible();
  expect(await fits(page, ".sheet")).toEqual({ page: true, box: true });
  const m = await login(PHONES.boleManager);
  const dest = await branch("Dire Dawa Center");
  const b = await api(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET100", shipmentIds: [s.id] });
  const pm = await loginAs(browser, "0911000010");
  await pm.goto(`/print/batch/${b.data.batch.id}`);
  await expect(pm.getByText(b.data.batch.code).first()).toBeVisible();
  expect(await fits(pm, ".print-area")).toEqual({ page: true, box: true });
});

test("R28-10 pick up: a wrong code + Enter, typed fast, never opens another item", async ({ browser }) => {
  await readyItem(); // at least one item waits at Dire Dawa
  const page = await loginAs(browser, "0911000021"); // Dire Dawa counter
  // The first list ("waiting at your branch") has exactly one item. The search for the typed code is slow.
  await page.route(/\/api\/v1\/pickup\?q=/, async (r) => {
    const q = new URL(r.request().url()).searchParams.get("q");
    const res = await r.fetch();
    if (!q) {
      const json = await res.json();
      return r.fulfill({ response: res, json: { ...json, shipments: json.shipments.slice(0, 1) } });
    }
    await new Promise((ok) => setTimeout(ok, 1000));
    return r.fulfill({ response: res });
  });
  await page.goto("/pickup");
  await expect(page.getByText("Ready to pick up at your branch")).toBeVisible();
  const box = page.getByRole("textbox", { name: /Code/ });
  await box.fill("ADD-00000");
  await box.press("Enter"); // before the search came back
  await expect(page.getByText("No item found for your branch")).toBeVisible();
  await expect(page.getByRole("button", { name: "Done — give the item" })).toHaveCount(0);
});
