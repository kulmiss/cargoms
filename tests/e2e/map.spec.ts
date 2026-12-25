// The live map on the owner's Home page.
// The real map pictures come from OpenStreetMap. The test computer cannot download them, so the test gives a
// stand-in picture for each map square, and checks that the map asks for the right squares and draws everything.
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { call, login, PHONES } from "../api/helpers";
import type { Branch } from "../api/types";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("the owner's live map shows the map squares, every branch with a place, and the routes", async ({ browser }) => {
  const asked: string[] = [];
  const page = await loginAs(browser, "0911000001");
  await page.context().route(/tile\.openstreetmap\.org/, (r) => {
    asked.push(r.request().url());
    return r.fulfill({ status: 200, contentType: "image/png", body: PNG });
  });
  await page.goto("/");
  const map = page.locator(".leaflet-container");
  await expect(map).toBeVisible();
  // Map squares were asked from OpenStreetMap, with the right address shape, and shown.
  await expect.poll(() => asked.length).toBeGreaterThan(3);
  for (const u of asked) expect(u).toMatch(/^https:\/\/[abc]\.tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/);
  await expect.poll(() => page.locator(".leaflet-tile-loaded").count()).toBeGreaterThan(3);
  // One dot for each branch that has a place on the map.
  const o = await login(PHONES.owner);
  const branches = (await call(o, "GET", "/branches")).data.branches.filter(
    (b: Branch) => b.lat != null && b.lng != null,
  );
  const dash = (await call(o, "GET", "/dashboard")).data;
  const routes = (dash.map?.routes ?? dash.routes ?? []).length;
  await expect.poll(() => map.locator("path.leaflet-interactive").count()).toBe(branches.length + routes);
  // The OpenStreetMap credit is shown (their rule for using the map).
  await expect(map.getByText("OpenStreetMap")).toBeVisible();
});

// What the owner saw in a screen video: when the page scrolled, the map went OVER the dark top bar,
// and the top bar covered the top of the side menu (the "New shipment" button was cut).
test("the top bar stays on top of the map, and the side menu starts below the top bar, also after scrolling", async ({
  browser,
}) => {
  const page = await loginAs(browser, "0911000001");
  await page
    .context()
    .route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: "image/png", body: PNG }));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const map = page.locator(".leaflet-container");
  await expect(map).toBeVisible();
  // Map squares and lines do not react to the mouse, so the browser's "what is at this point" skips them.
  // For this check only, make every part of the map react, so we really see what is drawn on top.
  await page.addStyleTag({ content: ".leaflet-container * { pointer-events: auto !important; }" });
  await expect.poll(() => page.locator(".leaflet-tile-loaded").count()).toBeGreaterThan(3);
  const header = page.locator("header").first();
  const menu = page.locator("aside").first();
  const cta = menu.getByRole("link", { name: "New shipment" });

  // What is drawn at a point: the element on top there.
  const topAt = (x: number, y: number) =>
    page.evaluate(
      ([x, y]) => {
        const el = document.elementFromPoint(x, y);
        return el?.closest("header")
          ? "header"
          : el?.closest(".leaflet-container")
            ? "map"
            : el?.closest("aside")
              ? "menu"
              : (el?.tagName ?? "none");
      },
      [x, y] as const,
    );

  for (const scroll of [0, 150, 300, 600]) {
    await page.evaluate((y) => window.scrollTo(0, y), scroll);
    await page.waitForTimeout(100);
    const h = (await header.boundingBox())!;
    const m = (await menu.boundingBox())!;
    const b = (await cta.boundingBox())!;
    // The menu (and its "New shipment" button) begins at or below the bottom of the top bar.
    expect(m.y).toBeGreaterThanOrEqual(h.y + h.height - 1);
    expect(b.y).toBeGreaterThanOrEqual(h.y + h.height - 1);
    expect(await topAt(b.x + b.width / 2, b.y + b.height / 2)).toBe("menu");
    // The top bar is always fully on screen.
    expect(h.y).toBeGreaterThanOrEqual(0);
    // Middle of the top bar, right side (where the name and buttons are): the top bar is on top, not the map.
    expect(await topAt(1000, h.y + h.height / 2)).toBe("header");
  }
  // The map is under the top bar now: scroll so the map is right below the top, and check the top bar row.
  await map.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, 60));
  const h = (await header.boundingBox())!;
  for (const x of [400, 700, 1000, 1200]) expect(await topAt(x, h.y + h.height / 2)).toBe("header");

  // The demo banner (only on the demo website) stays on screen above the top bar and covers nothing.
  const banner = page.getByTestId("demo-banner");
  if (await banner.count()) {
    const bb = (await banner.boundingBox())!;
    expect(bb.y).toBe(0);
    expect(h.y).toBeGreaterThanOrEqual(bb.y + bb.height - 1);
  }
});

// After "Icons only" (the menu gets small), the map box gets wider. The map must learn its new size and fill
// the new space (before, a gray strip was left on the right).
test("the map fills its box after the side menu changes size", async ({ browser }) => {
  const page = await loginAs(browser, "0911000001");
  await page
    .context()
    .route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: "image/png", body: PNG }));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const map = page.locator(".leaflet-container");
  await expect(map).toBeVisible();
  await expect.poll(() => page.locator(".leaflet-tile-loaded").count()).toBeGreaterThan(3);
  const toggle = page
    .locator("aside")
    .first()
    .getByTitle(/Show icons only|Show full menu/);
  // The map draws its lines on a picture that is 1.2 times the size the map THINKS it has.
  // So: picture width / 1.2 = the width the map knows. It must be the same as the real box width.
  const sizes = () =>
    map.evaluate((el) => {
      const svg = el.querySelector("svg");
      return Math.abs(Number(svg?.getAttribute("width") ?? 0) / 1.2 - el.clientWidth);
    });
  expect(await sizes()).toBeLessThanOrEqual(2);
  for (let i = 0; i < 2; i++) {
    const before = await map.evaluate((el) => el.clientWidth);
    await toggle.click(); // small menu, then full menu again (the test leaves it as it was)
    await expect.poll(() => map.evaluate((el) => el.clientWidth)).not.toBe(before);
    await expect.poll(sizes).toBeLessThanOrEqual(2);
  }
});

// Security hunt 4: before, the map read a branch name as HTML, so code in a name ran for everybody who saw the map.
test("a branch name with code in it is only text on the map, for staff and for customers", async ({ browser }) => {
  const o = await login(PHONES.owner);
  const all: Branch[] = (await call(o, "GET", "/branches")).data.branches;
  const b = all.find((x) => x.lat != null && x.lng != null && x.active)!;
  const bad = "<img src=x onerror=\"document.body.id='hacked'\">Bad";
  expect((await call(o, "PATCH", `/branches/${b.id}`, { name: bad })).status).toBe(200);
  try {
    const page = await loginAs(browser, "0911000001");
    for (const path of ["/", "/branches"]) {
      await page.goto(path);
      const map = page.locator(".leaflet-container");
      await expect(map.locator("path.leaflet-interactive").first()).toBeAttached();
      // Open the label of every point, like a mouse that moves over it.
      for (const dot of await map.locator("path.leaflet-interactive").all()) {
        await dot.dispatchEvent("mouseover");
        await dot.dispatchEvent("mousemove");
      }
      await expect(map.locator(".leaflet-tooltip", { hasText: "<img src=x" }).first()).toBeAttached();
      await expect(map.locator(".leaflet-tooltip img")).toHaveCount(0);
      await expect(page.locator("body#hacked")).toHaveCount(0);
    }
  } finally {
    await call(o, "PATCH", `/branches/${b.id}`, { name: b.name });
  }
});
