// The colors of the public website: the text on them must always be easy to read.
import { describe, expect, it } from "vitest";
import { contrast, DEFAULT_WEBSITE, textOn, websiteColors } from "../src/lib/website";

describe("website colors", () => {
  it("knows how easy a color is to read", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 1);
    expect(contrast("#777777", "#777777")).toBe(1);
  });
  it("puts black text on a light color and white text on a dark color", () => {
    expect(textOn("#ffee00")).toBe("#141414");
    expect(textOn("#1f46e0")).toBe("#ffffff");
    expect(textOn("#00785a")).toBe("#ffffff");
  });
  it("starts with colors that are easy to read", () => {
    const c = websiteColors(DEFAULT_WEBSITE);
    expect(contrast(c["--sun"], c["--on-sun"])).toBeGreaterThan(4.5);
    expect(contrast(c["--brand"], c["--on-brand"])).toBeGreaterThan(4.5);
  });
});
