// Small rules used on both the screen and the server.

/** Forbidden item words found in a text. */
export function forbiddenHits(text: string, list: string[]) {
  const t = text.toLowerCase();
  return list.filter((w) => {
    const words = w
      .toLowerCase()
      .replace(/\(.*?\)/g, "")
      .split(/[\s,/]+/)
      .filter((x) => x.length > 2);
    return words.some((x) => t.includes(x));
  });
}
