// Speed hunt 3: QR codes are drawn as SVG now, and the rows of a list do not load pages that nobody opened.
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { loginAs } from "./helpers";
import { login, mustSave, PHONES } from "../api/helpers";
import {
  BinaryBitmap,
  GlobalHistogramBinarizer,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} from "@zxing/library";

/** Reads a QR code from a picture. Like a camera that moves, it looks at a few sizes: one still picture is sometimes not enough. */
async function scan(page: Page, png: string) {
  for (const zoom of [1, 1.5, 2, 2.5, 3, 1.25, 1.75, 4]) {
    // The browser opens the picture and gives its gray dots, with a white edge around it.
    const { gray, wide, high } = await page.evaluate(
      async ({ png, zoom }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const [w, h] = [Math.round(img.width * zoom), Math.round(img.height * zoom)];
        const c = document.createElement("canvas");
        c.width = w + 40;
        c.height = h + 40;
        const g = c.getContext("2d")!;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 20, 20, w, h);
        const px = g.getImageData(0, 0, c.width, c.height).data;
        return { gray: Array.from(px).filter((_, k) => k % 4 === 0), wide: c.width, high: c.height };
      },
      { png, zoom },
    );
    const picture = new RGBLuminanceSource(Uint8ClampedArray.from(gray), wide, high);
    for (const blackOrWhite of [new HybridBinarizer(picture), new GlobalHistogramBinarizer(picture)]) {
      try {
        return new QRCodeReader().decode(new BinaryBitmap(blackOrWhite)).getText();
      } catch {
        // Not readable this way: try the next one.
      }
    }
  }
  return null;
}

test("the QR codes on the receipt and on each sticker can be scanned from the screen", async ({ browser }) => {
  const s = await mustSave(await login(PHONES.boleCounter), { boxes: 3 });
  const page = await loginAs(browser, "0911000011");
  for (const size of ["label", "a4"]) {
    await page.goto(`/print/${s.id}?doc=all&size=${size}`);
    const codes = page.locator("svg[data-qr]");
    await expect(codes).toHaveCount(4); // the receipt and 3 boxes
    for (let i = 0; i < 4; i++) {
      const png = (await codes.nth(i).screenshot({ scale: "css" })).toString("base64");
      const text = await scan(page, png);
      expect(text).toBe(await codes.nth(i).getAttribute("data-qr"));
      expect(text).toMatch(i ? new RegExp(`/t/${s.code}\\?b=${i}$`) : new RegExp(`/t/${s.code}$`));
    }
  }
});

test("Customers: the rows do not load the Shipments page before a click", async ({ browser }) => {
  const page = await loginAs(browser, "0911000011");
  const early: string[] = [];
  page.on("request", (r) => {
    if (/\/shipments\?q=.*_rsc=/.test(r.url())) early.push(r.url());
  });
  await page.goto("/customers");
  const link = page.locator('main a[href^="/shipments?q="]:visible').first();
  await expect(link).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(early).toEqual([]);
  await link.click();
  await expect(page).toHaveURL(/\/shipments\?q=/);
  await expect(page.getByRole("heading", { name: "Shipments" })).toBeVisible();
});
