import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import sharp from "sharp";
import { afterAll, beforeAll, expect, it } from "vitest";
import { iconUrl, makeIcon } from "../src/lib/phone-app";

let dir: string;
const before = process.env.UPLOAD_DIR;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "icon-"));
  process.env.UPLOAD_DIR = dir;
  mkdirSync(join(dir, "branding"));
  // A wide red logo.
  const red = await sharp({ create: { width: 300, height: 100, channels: 3, background: "#ff0000" } })
    .png()
    .toBuffer();
  writeFileSync(join(dir, "branding", "logo.png"), red);
});
afterAll(() => {
  rmSync(dir, { recursive: true });
  if (before === undefined) delete process.env.UPLOAD_DIR;
  else process.env.UPLOAD_DIR = before;
});

async function pixel(icon: Buffer, x: number, y: number) {
  const { data, info } = await sharp(icon).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [...data.subarray(i, i + 3)];
}

it("the logo is in the middle, whole, on white", async () => {
  const icon = await makeIcon(192, { logoUrl: "/api/v1/files/branding/logo.png", brandColor: "#0000ff" });
  expect(await pixel(icon, 96, 96)).toEqual([255, 0, 0]);
  expect(await pixel(icon, 4, 96)).toEqual([255, 255, 255]);
  expect(await pixel(icon, 96, 40)).toEqual([255, 255, 255]);
});

it("no logo, or the file is gone: our box on the company color", async () => {
  for (const logoUrl of ["", "/api/v1/files/branding/gone.png", "/api/v1/files/branding/../proof/x.png"]) {
    const icon = await makeIcon(192, { logoUrl, brandColor: "#0000ff" });
    expect(await pixel(icon, 4, 4)).toEqual([0, 0, 255]);
  }
});

it("a new logo or color gives a new address", () => {
  const a = iconUrl(192, { logoUrl: "", brandColor: "#0000ff" });
  expect(a).not.toBe(iconUrl(192, { logoUrl: "", brandColor: "#0000fe" }));
  expect(a).toBe(iconUrl(192, { logoUrl: "", brandColor: "#0000ff" }));
});
