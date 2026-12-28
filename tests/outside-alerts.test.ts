import { describe, it, expect } from "vitest";
import { findProblems, hasWaited, type Facts } from "../src/modules/outside-alerts/problems";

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

describe("a backup alert does not come too early", () => {
  const MIN = 60_000;
  /** Checks every 2 minutes, from one minute to another. Gives the last answer. */
  const checks = (from: number, to: number, old?: ReturnType<typeof hasWaited>) => {
    for (let m = from; m <= to; m += 2) old = hasWaited(old, m * MIN);
    return old!;
  };
  it("only after 30 minutes", () => {
    expect(checks(1000, 1000).ready).toBe(false);
    expect(checks(1000, 1028).ready).toBe(false);
    expect(checks(1000, 1030).ready).toBe(true);
  });
  it("the computer was asleep: it counts from the start", () => {
    const before = checks(1000, 1040);
    expect(checks(1600, 1600, before).ready).toBe(false);
    expect(checks(1600, 1630, before).ready).toBe(true);
  });
  it("a short restart of the app does not start it again", () => {
    expect(checks(1025, 1031, checks(1000, 1020)).ready).toBe(true);
  });
  it("only the backup problems wait", () => {
    const all = findProblems({ ...good, dbOk: false, backup: "old", backupCopy: "old", errors: 9 });
    expect(all.filter((p) => p.backup).map((p) => p.key)).toEqual(["backup", "backup-copy"]);
  });
});
