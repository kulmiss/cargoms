// UI and UX fixes, sixth round (25 Dec 2026): small parts, no app and no database.
import { describe, it, expect } from "vitest";
import { parseScan } from "../src/modules/scan/parse";
import { formatDayKey } from "../src/lib/dates";
import { withoutLink } from "../src/modules/messages/notify";

describe("codes as people type them", () => {
  for (const [typed, box] of [
    ["add 53833", null],
    ["ADD53833", null],
    ["ADD - 53833", null],
    ["add–53833", null],
    ["ADD-53833-2", 2],
    ["ADD 53833 2", 2],
  ] as const)
    it(typed, () => expect(parseScan(typed)).toEqual({ code: "ADD-53833", box }));
  it("only numbers is not a full code", () => expect(parseScan("53833")).toBeNull());
});

it("a month in the Ethiopian calendar shows its first and last day", () => {
  expect(formatDayKey("2026-12", "ethiopian")).toBe("22 Hidar to 22 Tahsas 2019");
  expect(formatDayKey("2026-09", "ethiopian")).toBe("26 Nehase 2018 to 20 Meskerem 2019");
});

describe("tracking is off: no link in the messages", () => {
  it("the sentence with the link goes away", () => {
    expect(withoutLink("{company}: Your item {code} is saved. Pick up at {branch}. Track: {link}")).toBe(
      "{company}: Your item {code} is saved. Pick up at {branch}.",
    );
  });
  it("a text in one sentence keeps its other words", () => {
    expect(withoutLink("Item {code} is saved, see: {link}")).toBe("Item {code} is saved, ");
  });
});
