import QRCode from "qrcode";

/** A QR code as one SVG path (1 unit for each small square). "size" has a free edge of 1 on each side. */
export function qrPath(text: string) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  let path = "";
  for (let y = 0; y < modules.size; y++)
    for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return { path, size: modules.size + 2 };
}
