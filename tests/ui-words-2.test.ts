import { describe, expect, it } from "vitest";
import { messageNote } from "../src/lib/message-note";
import { changedLines } from "../src/lib/activity-values";
import { activityText } from "../src/lib/activity-names";
import { formatDayKey } from "../src/lib/dates";

describe("easy words (UI and UX fixes, second round)", () => {
  it("message notes", () => {
    expect(messageNote(null)).toBe("");
    expect(messageNote("WHATSAPP: fetch failed | SMS: fetch failed")).toBe(
      "WhatsApp and SMS: no connection to Twilio.",
    );
    expect(messageNote("WHATSAPP: not on WhatsApp")).toBe("WhatsApp: this phone has no WhatsApp.");
    // A note we do not know is not hidden.
    expect(messageNote("SMS: Something new 12345")).toBe("SMS: Something new 12345.");
  });
  it("days and months", () => {
    expect(formatDayKey("2026-12-24")).toBe("24 Dec 2026");
    expect(formatDayKey("2026-12")).toBe("Dec 2026");
    expect(formatDayKey("2026-12-24", "ethiopian")).toBe("15 Tahsas 2019");
    expect(formatDayKey("ADD-48213")).toBe("ADD-48213");
    expect(activityText("Saved counted money for Bole, 2026-12-24", (d) => formatDayKey(d))).toBe(
      "Saved counted money for Bole, 24 Dec 2026",
    );
  });
  it("activity values: only what changed, no computer words", () => {
    const old = {
      id: "cmy1",
      name: "Big bag",
      lowAt: 20,
      active: true,
      kind: "SHIPMENT",
      createdAt: "2026-12-24T10:48:28.199Z",
    };
    expect(changedLines(old, { name: "Big bag", lowAt: 30, active: false, kind: "SHIPMENT" })).toEqual([
      { name: "Alert when under", before: "20", after: "30" },
      { name: "In use", before: "Yes", after: "No" },
    ]);
    expect(changedLines(null, { cityId: "x", flightNumber: "ET 303", note: "" })).toEqual([
      { name: "Flight number", before: null, after: "ET 303" },
      { name: "Note", before: null, after: "Empty" },
    ]);
    expect(changedLines(["a"], ["a", "b"])).toEqual([{ name: "Value", before: "a", after: "a, b" }]);
    expect(changedLines(null, null)).toEqual([]);
  });
});
