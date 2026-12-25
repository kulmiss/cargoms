// The QR codes on receipts and stickers are drawn by us (src/lib/qr.ts). A scanner must be able to read them.
import { describe, it, expect } from "vitest";
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from "@zxing/library";
import { qrPath } from "@/lib/qr";

/** Draws the path in black and white, like a printer, and reads it. */
function read(text: string, dot = 6) {
  const { path, squares } = qrPath(text);
  const edge = 4;
  const wide = (squares + 2 * edge) * dot;
  const gray = new Uint8ClampedArray(wide * wide).fill(255);
  for (const m of path.matchAll(/M(\d+) (\d+)h(\d+)v1H(\d+)z/g)) {
    const [x, y, w, back] = m.slice(1).map(Number);
    expect(back).toBe(x);
    for (let py = (y + edge) * dot; py < (y + edge + 1) * dot; py++)
      gray.fill(0, py * wide + (x + edge) * dot, py * wide + (x + edge + w) * dot);
  }
  return new QRCodeReader()
    .decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, wide, wide))))
    .getText();
}

describe("QR codes", () => {
  it("a scanner reads the same text", () => {
    for (const text of [
      "https://cargo.example.com/t/ADD-48213",
      "https://cargo.example.com/t/ADD-48213?b=1",
      "https://a-very-long-company-name.example.com.et/t/MGQ-123456?b=50",
      "ADD-48213",
    ])
      expect(read(text)).toBe(text);
  });

  it("is fast: 50 codes in much less than the 600 ms of before", () => {
    qrPath("warm up");
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) qrPath(`https://cargo.example.com/t/ADD-48213?b=${i}`);
    expect(performance.now() - t0).toBeLessThan(300);
  });
});
