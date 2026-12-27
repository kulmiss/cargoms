// The look of the public website: 2 colors. Big yellow parts use the main color, the most important buttons use the accent.
// They are only for the public website. The staff pages keep the brand color (Settings > Branding).
export const DEFAULT_WEBSITE = { mainColor: "#ffee00", accentColor: "#d9300f" };
export type WebsiteSettings = typeof DEFAULT_WEBSITE;

const BLACK = "#141414";
const WHITE = "#ffffff";

/** How bright a color like #ffee00 is, from 0 (black) to 1 (white). */
function brightness(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How easy it is to read one color on the other: 1 (not at all) to 21 (black on white). 4.5 is good for normal text. */
export function contrast(a: string, b: string) {
  const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** Black or white: the one that is easier to read on this color. */
export const textOn = (color: string) => (contrast(color, BLACK) >= contrast(color, WHITE) ? BLACK : WHITE);

/** The colors as CSS variables, for the box around the public website. */
export function websiteColors({ mainColor, accentColor }: WebsiteSettings) {
  return {
    "--sun": mainColor,
    "--on-sun": textOn(mainColor),
    "--brand": accentColor,
    "--on-brand": textOn(accentColor),
  } as Record<string, string>;
}
