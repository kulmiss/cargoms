import { describe, expect, it } from "vitest";
import { many } from "@/lib/plural";
import { actionName, activityText } from "@/lib/activity-names";

describe("easy words on the screen", () => {
  it("counts: 1 box, 2 boxes, 0 items", () => {
    expect(many(1, "box", "boxes")).toBe("1 box");
    expect(many(2, "box", "boxes")).toBe("2 boxes");
    expect(many(0, "item")).toBe("0 items");
  });
  it("Activity Log: no code names, also for old lines and new codes", () => {
    expect(actionName("settings.update")).toBe("Settings changed");
    expect(actionName("batch.sent_back")).toBe("Batch: sent back");
    expect(activityText("Changed setting: maxWeightKg")).toBe("Changed setting: Max weight per box");
    expect(activityText("Changed setting: Loyalty rewards")).toBe("Changed setting: Loyalty rewards");
    expect(activityText("Made batch B-1 with 1 item")).toBe("Made batch B-1 with 1 item");
  });
});
