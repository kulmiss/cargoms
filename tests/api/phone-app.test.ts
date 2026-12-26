// CargoMS as an app on the phone: the file that phones read, and its pictures.
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { BASE } from "./helpers";

describe("app on the phone", () => {
  it("the staff pages name the app file, the customer pages do not", async () => {
    expect(await (await fetch(`${BASE}/login`)).text()).toContain("/staff.webmanifest");
    expect(await (await fetch(`${BASE}/welcome`)).text()).not.toContain("/staff.webmanifest");
  });

  it("has the company name, opens full screen, and every picture has the size it says", async () => {
    const res = await fetch(`${BASE}/staff.webmanifest`);
    expect(res.headers.get("content-type")).toContain("application/manifest+json");
    const app = await res.json();
    expect(app).toMatchObject({ display: "standalone", start_url: "/login" });
    expect(app.name).toBeTruthy();
    for (const icon of app.icons as { src: string; sizes: string }[]) {
      const pic = await sharp(Buffer.from(await (await fetch(BASE + icon.src)).arrayBuffer())).metadata();
      expect([pic.format, `${pic.width}x${pic.height}`]).toEqual(["png", icon.sizes]);
    }
  });

  it("makes no pictures of other sizes", async () => {
    for (const size of ["9999", "0", "abc"]) expect((await fetch(`${BASE}/app-icon/${size}`)).status).toBe(404);
  });
});
