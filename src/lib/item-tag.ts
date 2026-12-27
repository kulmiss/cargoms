// What is inside a box: the item tags that the worker picked, and the extra text.

/** So the receipt stays short. */
export const MAX_TAGS = 10;

/** For workers: "Clothes, Shoes - red shirts". Old boxes have only the text, and many new boxes only tags. */
export const insideText = (b: { tagNames: string[]; description: string }) =>
  [b.tagNames.join(", "), b.description].filter(Boolean).join(" - ");

/** The same tags, in any order. */
export const sameTags = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));
