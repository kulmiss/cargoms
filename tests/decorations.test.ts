import { describe, expect, it } from "vitest";
import { DECORATIONS, decorationNow, isDay } from "@/lib/decorations";
import { settingName } from "@/lib/activity-names";

const at = (t: string) => new Date(t);

describe("Holiday decorations", () => {
  it("off = nothing to show", () => {
    expect(decorationNow({ on: false, event: "ramadan", until: "" })).toBeNull();
  });
  it("on without a last day = it stays on", () => {
    expect(decorationNow({ on: true, event: "mawlid", until: "" }, at("2030-01-01T00:00:00Z"))?.name).toBe("Mawlid");
  });
  it("the last day still shows it. It ends at midnight in Addis Ababa (21:00 UTC)", () => {
    const s = { on: true, event: "new_year", until: "2027-01-03" } as const;
    expect(decorationNow(s, at("2027-01-03T20:59:00Z"))?.greeting).toBe("Happy New Year");
    expect(decorationNow(s, at("2027-01-03T21:00:00Z"))).toBeNull();
  });
  it("knows a real day from a wrong one", () => {
    expect(isDay("2027-01-03")).toBe(true);
    for (const bad of ["2027-02-31", "2027-1-3", "tomorrow", "", "2027-13-01"]) expect(isDay(bad), bad).toBe(false);
  });
  it("has the 6 events and an easy name in the Activity Log", () => {
    expect(DECORATIONS).toHaveLength(6);
    expect(settingName("decoration")).toBe("Holiday decorations");
  });
});
