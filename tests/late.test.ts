// The words for how late an item is ("3 days 4 hours late").
import { describe, expect, it } from "vitest";
import { lateText } from "../src/lib/late";

const now = new Date("2026-12-27T07:00:00Z").getTime();
const ago = (hours: number) => new Date(now - hours * 36e5).toISOString();

describe("how late an item is", () => {
  it("says days and hours in easy words", () => {
    expect(lateText(ago(76.9), false, now)).toBe("3 days 4 hours late");
    expect(lateText(ago(25), false, now)).toBe("1 day 1 hour late");
    expect(lateText(ago(48), false, now)).toBe("2 days late");
    expect(lateText(ago(5), false, now)).toBe("5 hours late");
  });
  it("is short in small places", () => {
    expect(lateText(ago(76), true, now)).toBe("3d 4h late");
    expect(lateText(ago(48), true, now)).toBe("2d late");
    expect(lateText(ago(5), true, now)).toBe("5h late");
  });
  it("says only Late when the time is not known, or is less than 1 hour", () => {
    expect(lateText(null, false, now)).toBe("Late");
    expect(lateText(ago(0.5), false, now)).toBe("Late");
    expect(lateText(ago(-3), true, now)).toBe("Late");
  });
});
