import QRCode from "qrcode";

/**
 * A QR code as one SVG path (1 unit for each small square).
 * "squares" = how wide it is. "size" = the same with a free edge of 1 on each side.
 * Speed: making a PNG picture took about 12 ms for each code (0.6 seconds for an item with 50 boxes),
 * and the whole app waited. This takes less than 1 ms, and it prints sharp at every size.
 */
export function qrPath(text: string) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  let path = "";
  for (let y = 0; y < modules.size; y++)
    for (let x = 0; x < modules.size; x++) {
      if (!modules.get(y, x)) continue;
      // Dark squares next to each other are one long piece, so no thin white lines can show between them.
      const start = x;
      while (x + 1 < modules.size && modules.get(y, x + 1)) x++;
      path += `M${start} ${y}h${x - start + 1}v1H${start}z`;
    }
  return { path, squares: modules.size, size: modules.size + 2 };
}
