// The customer website: the texts, and colors that must always be easy to read.
import { describe, expect, it } from "vitest";
import {
  COLORS,
  colorWarnings,
  contrast,
  DEFAULT_WEBSITE,
  FIRST_QUESTIONS,
  siteTexts,
  TEXTS,
  textOn,
  websiteColors,
  WEBSITE_LIMITS,
  wrongWord,
} from "../src/lib/website";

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
  it("warns about colors that are hard to read, and never about a ready color", () => {
    for (const main of COLORS.mainColor)
      for (const accent of COLORS.accentColor)
        expect(colorWarnings({ mainColor: main.color, accentColor: accent.color }), main.name + accent.name).toEqual(
          [],
        );
    expect(colorWarnings({ mainColor: "#101a4a", accentColor: "#d9300f" })[0]).toContain("hard to see on black");
    expect(colorWarnings({ mainColor: "#ffee00", accentColor: "#ffe800" })[0]).toContain("almost the same");
    expect(colorWarnings({ mainColor: "#ffee00", accentColor: "#7a7a7a" })[0]).toContain("hard to read");
  });
});

describe("website texts", () => {
  const fill = { company: "Juba Express", days: "14", kg: "50" };
  const site = (x: Partial<typeof DEFAULT_WEBSITE>) => siteTexts({ ...DEFAULT_WEBSITE, ...x }, fill);

  it("uses the first text until it is changed, also when the box is empty", () => {
    expect(site({}).t("top.title")).toBe("Send a box to another city. We fly it.");
    expect(site({ texts: { "top.title": "" } }).t("top.title")).toBe("Send a box to another city. We fly it.");
    expect(site({ texts: { "top.title": "Hello" } }).t("top.title")).toBe("Hello");
  });
  it("fills in the company name and the days", () => {
    expect(site({}).t("top.text")).toContain("a Juba Express branch");
    expect(site({}).questions.some((x) => x.a.includes("within 14 days"))).toBe(true);
    expect(siteTexts(DEFAULT_WEBSITE, { ...fill, days: "" }).questions).toHaveLength(FIRST_QUESTIONS.length - 1);
  });
  it("finds a word in {} that the system does not know", () => {
    expect(wrongWord("Hello {company}")).toBeNull();
    expect(wrongWord("Hello {compani}")).toBe("{compani}");
  });
  it("does not show lines that are not ready", () => {
    expect(site({ questions: [{ q: "Hi?", a: " " }] }).questions).toEqual([]);
    expect(site({ reviews: [{ name: "Sara", city: "", text: "" }] }).reviews).toEqual([]);
  });
  it("every first text fits in its own box", () => {
    for (const [key, x] of Object.entries(TEXTS)) expect(x.text.length, key).toBeLessThanOrEqual(x.max);
    expect(FIRST_QUESTIONS.length).toBeLessThanOrEqual(WEBSITE_LIMITS.questions);
  });
});
