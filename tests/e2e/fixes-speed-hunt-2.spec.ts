// Speed hunt 2: the browser gets the data of a page early (askEarly in load-problem.tsx).
// Every address must be asked one time only, not early and then again.
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { usesEarlyAnswers } from "../../src/lib/device";

test("a page asks for its data early, and only one time @phone", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  // Safari would ask two times, so it gets no early hint. It still asks one time only.
  const early = usesEarlyAnswers(await page.evaluate(() => navigator.userAgent));
  for (const path of ["/", "/shipments", "/shipments/new", "/incoming", "/customers?q=a&page=1", "/pickup"]) {
    const asked: string[] = [];
    const note = (r: { url(): string }) => {
      if (r.url().includes("/api/v1/")) asked.push(r.url().split("/api/v1")[1]);
    };
    page.on("request", note);
    // The page from the server already names the addresses.
    const html = await (await page.goto(path))!.text();
    await page.waitForLoadState("networkidle");
    page.off("request", note);
    expect(/<link[^>]+as="fetch"/.test(html), path).toBe(early);
    expect(asked.length, path).toBeGreaterThan(0);
    expect(asked.toSorted(), path).toEqual([...new Set(asked)].sort());
  }
});
