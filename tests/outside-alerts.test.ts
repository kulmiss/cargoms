import { describe, it, expect } from "vitest";
import { findProblems, type Facts } from "../src/modules/outside-alerts/problems";

const good: Facts = {
  dbOk: true,
  messages: { sent: 5, failed: 0, stuck: 0 },
  backup: "ok",
  backupHoursAgo: 3,
  disk: { freeGb: 40, freePct: 60 },
  errors: 0,
};
const keys = (f: Partial<Facts>) => findProblems({ ...good, ...f }).map((p) => p.key);

describe("phone alerts: what is a problem", () => {
  it("all good = no alert", () => expect(keys({})).toEqual([]));
  it("database down", () => expect(keys({ dbOk: false })).toEqual(["db"]));
  it("SMS: 3 failed and none sent in 30 minutes", () =>
    expect(keys({ messages: { sent: 0, failed: 3, stuck: 0 } })).toEqual(["sms"]));
  it("SMS: some failed but others were sent = no alert (one wrong number is normal)", () =>
    expect(keys({ messages: { sent: 1, failed: 6, stuck: 0 } })).toEqual([]));
  it("SMS: messages stuck waiting", () =>
    expect(keys({ messages: { sent: 2, failed: 0, stuck: 3 } })).toEqual(["sms"]));
  it("SMS off or Twilio not set up = no SMS alert", () => expect(keys({ messages: null })).toEqual([]));
  it("backup failed or too old; unknown (a laptop with no backup box) = no alert", () => {
    expect(keys({ backup: "failed" })).toEqual(["backup"]);
    expect(keys({ backup: "old", backupHoursAgo: null })).toEqual(["backup"]);
    expect(keys({ backup: "unknown" })).toEqual([]);
  });
  it("second backup copy failed or too old = alert; off (not set up) = no alert", () => {
    expect(keys({ backupCopy: "failed", backupCopyHoursAgo: 40 })).toEqual(["backup-copy"]);
    expect(keys({ backupCopy: "old", backupCopyHoursAgo: null })).toEqual(["backup-copy"]);
    expect(keys({ backupCopy: "off" })).toEqual([]);
    expect(keys({ backupCopy: "ok", backupCopyHoursAgo: 3 })).toEqual([]);
  });
  it("disk almost full", () => {
    expect(keys({ disk: { freeGb: 30, freePct: 8 } })).toEqual(["disk"]);
    expect(keys({ disk: { freeGb: 1.5, freePct: 40 } })).toEqual(["disk"]);
  });
  it("many errors", () => expect(keys({ errors: 5 })).toEqual(["errors"]));
  it("the text is short and simple", () => {
    for (const p of findProblems({
      dbOk: false,
      messages: null,
      backup: "failed",
      backupHoursAgo: 40,
      disk: { freeGb: 1, freePct: 2 },
      errors: 9,
    })) {
      expect((p.title + p.help).length).toBeLessThan(220);
    }
  });
});
