import { describe, it, expect } from "vitest";
import { dayKey, daysAgo, formatWhen, localDayStart, moveDay, startOfLocalDay } from "../src/lib/dates";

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

describe("the first moment of a day", () => {
  const hours = (day: string, zone: string) =>
    (localDayStart(moveDay(day, 1), zone).getTime() - localDayStart(day, zone).getTime()) / 3_600_000;

  it("is midnight where the clocks never change", () => {
    expect(localDayStart("2026-12-24", tz).toISOString()).toBe("2026-12-23T21:00:00.000Z");
    expect(hours("2026-12-24", tz)).toBe(24);
  });
  it("is right on the days when the clocks change: 23 or 25 hours", () => {
    expect(localDayStart("2026-03-29", "Europe/Berlin").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(hours("2026-03-29", "Europe/Berlin")).toBe(23);
    expect(hours("2026-10-25", "Europe/Berlin")).toBe(25);
    expect(hours("2026-10-04", "Australia/Sydney")).toBe(23);
    // In Egypt the clocks change at midnight: that day starts at 01:00.
    expect(localDayStart("2026-04-24", "Africa/Cairo").toISOString()).toBe("2026-04-23T22:00:00.000Z");
    expect(hours("2026-04-24", "Africa/Cairo")).toBe(23);
  });
  it("today starts today, also late on the evening of a day when the clocks changed", () => {
    // Before, 23:30 on this day in Berlin gave a start one hour too early: the last hour of the day before was counted.
    const start = startOfLocalDay("Europe/Berlin", new Date("2026-03-29T21:30:00Z"));
    expect(start.toISOString()).toBe("2026-03-28T23:00:00.000Z");
  });
  it("belongs to its day, and the moment before does not (each day of a year)", () => {
    for (const zone of ["Europe/Berlin", "Africa/Cairo", "Australia/Sydney", "America/New_York", "Asia/Beirut", tz])
      for (let day = "2026-01-01"; day < "2027-01-01"; day = moveDay(day, 1)) {
        const start = localDayStart(day, zone);
        expect(dayKey(start, zone), `${zone} ${day}`).toBe(day);
        expect(dayKey(new Date(start.getTime() - 1), zone), `${zone} ${day}`).toBe(moveDay(day, -1));
      }
  });
});
