import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { backupStatus } from "../src/lib/backup";

const dir = (json?: object) => {
  const d = mkdtempSync(join(tmpdir(), "bk-"));
  if (json) writeFileSync(join(d, "last-backup.json"), JSON.stringify(json));
  return d;
};
const now = Date.parse("2026-12-16T12:00:00Z");

describe("backup status (the app warns the owner when backups stop)", () => {
  it("no backup folder set (a laptop): unknown, no warning", async () => {
    expect((await backupStatus(undefined, now)).state).toBe("unknown");
  });
  it("a good copy 9 hours ago: ok", async () => {
    expect((await backupStatus(dir({ ok: true, lastGoodAt: "2026-12-16T03:00:00Z" }), now)).state).toBe("ok");
  });
  it("last try failed, but a good copy is still recent: failed", async () => {
    expect((await backupStatus(dir({ ok: false, lastGoodAt: "2026-12-16T03:00:00Z" }), now)).state).toBe("failed");
  });
  it("no good copy for 2 days: old", async () => {
    expect((await backupStatus(dir({ ok: true, lastGoodAt: "2026-12-14T03:00:00Z" }), now)).state).toBe("old");
  });
  it("folder there but no backup ever: old", async () => {
    expect((await backupStatus(dir(), now)).state).toBe("old");
  });
});
