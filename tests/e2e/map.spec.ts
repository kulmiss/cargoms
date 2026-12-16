// The live map on the owner's Home page.
// The real map pictures come from OpenStreetMap. The test computer cannot download them, so the test gives a
// stand-in picture for each map square, and checks that the map asks for the right squares and draws everything.
import { test, expect } from "@playwright/test";
import { loginAs } from "./helpers";
import { call, login, PHONES } from "../api/helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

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
  const branches = (await call(o, "GET", "/branches")).data.branches.filter((b: any) => b.lat != null && b.lng != null);
  const dash = (await call(o, "GET", "/dashboard")).data;
  const routes = (dash.map?.routes ?? dash.routes ?? []).length;
  await expect.poll(() => map.locator("path.leaflet-interactive").count()).toBe(branches.length + routes);
  // The OpenStreetMap credit is shown (their rule for using the map).
  await expect(map.getByText("OpenStreetMap")).toBeVisible();
});
