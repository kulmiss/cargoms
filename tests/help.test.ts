import { describe, expect, it } from "vitest";
import { HELP_TOPICS, topicsFor, topicText } from "@/modules/help/content";
import { READY_ROLES } from "@/lib/permissions";

const ALL_ON = () => true;
function viewer(key: string, features: (f: string) => boolean = ALL_ON) {
  const r = READY_ROLES.find((x) => x.key === key)!;
  return {
    can: (p: string) => r.isSuperAdmin || r.permissions.includes(p),
    on: features,
    isOwner: r.isSuperAdmin || r.key === "owner",
  };
}
const ids = (key: string, f?: (x: string) => boolean) => topicsFor(viewer(key, f)).map((t) => t.id);
const GENERAL = HELP_TOPICS.filter((t) => t.part === "general").map((t) => t.id);

describe("Help guide", () => {
  it("every role sees all general topics", () => {
    for (const r of READY_ROLES) for (const g of GENERAL) expect(ids(r.key)).toContain(g);
  });

  it("driver sees only driver work, no money or prices", () => {
    const d = ids("driver");
    expect(d).toEqual(expect.arrayContaining(["trips", "driver-scan"]));
    for (const no of ["new-shipment", "money-at-counter", "money-check", "prices", "pickup", "customers", "two-step"])
      expect(d).not.toContain(no);
  });

  it("counter worker sees counter work, not manager or owner work", () => {
    const c = ids("counter_worker");
    expect(c).toEqual(expect.arrayContaining(["new-shipment", "pickup", "scan", "find-shipment"]));
    for (const no of ["cancel", "batches", "money-check", "prices", "workers-manage", "trips", "two-step"])
      expect(c).not.toContain(no);
  });

  it("branch manager sees batches and money check, not prices or settings", () => {
    const m = ids("branch_manager");
    expect(m).toEqual(
      expect.arrayContaining(["batches", "drivers", "money-check", "cancel", "unlock", "new-shipment"]),
    );
    for (const no of ["prices", "settings", "features", "requests", "trips"]) expect(m).not.toContain(no);
  });

  it("owner sees owner work and two-step login, not feature switches", () => {
    const o = ids("owner");
    expect(o).toEqual(
      expect.arrayContaining(["two-step", "prices", "settings", "requests", "workers-manage", "roles"]),
    );
    expect(o).not.toContain("features");
    expect(ids("super_admin")).toContain("features");
    expect(o).not.toContain("landing-page");
    expect(ids("super_admin")).toContain("landing-page");
    expect(o).not.toContain("update-and-backup");
    expect(ids("super_admin")).toContain("update-and-backup");
  });

  it("a feature that is OFF hides its help", () => {
    const noPickup = ids("counter_worker", (f) => f !== "pickup");
    expect(noPickup).not.toContain("pickup");
    expect(noPickup).toContain("new-shipment");
  });

  it("topic ids are unique and search text has the words", () => {
    expect(new Set(HELP_TOPICS.map((t) => t.id)).size).toBe(HELP_TOPICS.length);
    expect(topicText(HELP_TOPICS.find((t) => t.id === "login")!)).toContain("forgot password");
  });
});
