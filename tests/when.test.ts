import { describe, it, expect } from "vitest";
import { daysAgo, formatWhen } from "../src/lib/dates";

const tz = "Africa/Addis_Ababa"; // 3 hours ahead of UTC
const now = new Date("2026-12-26T07:00:00Z"); // 10:00 there

describe("easy dates in lists", () => {
  it("says Today and Yesterday, by the day of the branch and not by 24 hours", () => {
    expect(formatWhen("2026-12-26T06:56:00Z", { timeZone: tz, time: true }, now)).toBe("Today, 09:56");
    // 21:30 UTC is already the next day in Addis Ababa.
    expect(formatWhen("2026-12-25T21:30:00Z", { timeZone: tz, time: true }, now)).toBe("Today, 00:30");
    expect(formatWhen("2026-12-25T20:30:00Z", { timeZone: tz, time: true }, now)).toBe("Yesterday, 23:30");
    expect(formatWhen("2026-12-25T20:30:00Z", { timeZone: tz }, now)).toBe("Yesterday");
  });
  it("shows the date for older days and for later days, also in the Ethiopian calendar", () => {
    expect(formatWhen("2026-12-24T09:00:00Z", { timeZone: tz, time: true }, now)).toBe("24 Dec 2026, 12:00");
    expect(formatWhen("2026-12-27T09:00:00Z", { timeZone: tz }, now)).toBe("27 Dec 2026");
    expect(formatWhen("2026-12-24T09:00:00Z", { timeZone: tz, calendar: "ethiopian" }, now)).toBe("15 Tahsas 2019");
    expect(formatWhen(null, {}, now)).toBe("");
  });
  it("counts the days an item waits", () => {
    expect(daysAgo("2026-12-26T01:00:00Z", tz, now)).toBe(0);
    expect(daysAgo("2026-12-08T15:33:00Z", tz, now)).toBe(18);
  });
});
