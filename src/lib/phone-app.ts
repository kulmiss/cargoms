// The system as an app on the phone: the name and the picture on the home screen. They come from Settings > Branding.
import { createHash } from "crypto";
import sharp from "sharp";
import { readLocalFile } from "./storage";

export const ICON_SIZES = [180, 192, 512]; // 180 = iPhone
export type Look = { logoUrl: string; brandColor: string };

/** A new logo or color gives a new address, so phones do not keep the old picture. */
export const iconUrl = (size: number, look: Look) =>
  `/app-icon/${size}?v=${createHash("sha256").update(`${look.logoUrl}|${look.brandColor}`).digest("hex").slice(0, 8)}`;

/** Phones cut the corners of the picture, so the logo stays inside the middle part. */
export async function makeIcon(size: number, look: Look) {
  const inside = Math.round(size * 0.7);
  const logo = await companyLogo(look.logoUrl, inside);
  const square = { width: size, height: size, channels: 3 as const };
  return sharp({ create: { ...square, background: logo ? "#ffffff" : look.brandColor } })
    .composite([{ input: logo ?? (await box(inside)), gravity: "centre" }])
    .png()
    .toBuffer();
}

async function companyLogo(url: string, size: number) {
  const name = /\/(branding\/[\w./-]+)$/.exec(url)?.[1];
  if (!name) return null;
  try {
    return await sharp(await readLocalFile(name))
      .resize(size, size, { fit: "contain", background: "#ffffff" })
      .png()
      .toBuffer();
  } catch {
    return null; // the file is gone or broken: use our own picture
  }
}

/** Without a logo: the white box of public/icon.svg. */
const box = (size: number) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="5 5 22 22"><path d="M16 6l9 5v10l-9 5-9-5V11z M7 11l9 5 9-5 M16 16v10" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`,
    ),
  )
    .png()
    .toBuffer();
