import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { backupStatus } from "../src/lib/backup";
import { realDumps, reportText } from "../src/modules/outside-alerts/backup-report";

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

describe("password lock and file names", () => {
  const good = { ok: true, lastGoodAt: "2026-12-16T03:00:00Z", at: "2026-12-16T03:00:00Z" };
  it("no password: not locked", async () => {
    expect((await backupStatus(dir(good), now)).locked).toBe(false);
    expect((await backupStatus(undefined, now)).locked).toBe(false);
  });
  it("with a password: locked, and the file names are read", async () => {
    const s = await backupStatus(
      dir({ ...good, locked: true, files: "cargoms_x.dump.gpg photos-uploads_x.tar.gz.gpg" }),
      now,
    );
    expect(s.locked).toBe(true);
    expect(s.files).toEqual(["cargoms_x.dump.gpg", "photos-uploads_x.tar.gz.gpg"]);
    expect(s.at).toBe("2026-12-16T03:00:00Z");
  });
  it("a strange file name can never point outside the backup folder", async () => {
    const s = await backupStatus(dir({ ...good, files: "../../etc/passwd /etc/shadow .env good.dump" }), now);
    expect(s.files).toEqual(["good.dump"]);
  });
});

describe("the Telegram backup message", () => {
  const base = {
    name: "My Cargo",
    at: "2026-12-16T00:05:00Z",
    dbBytes: 5 * 1024 * 1024,
    photoBytes: 100,
    fileNote: "",
  };
  it("says when (Ethiopia time), how big, the password and the second copy", () => {
    const t = reportText({ ...base, locked: true, copy: "ok" });
    expect(t).toContain("My Cargo: the daily backup worked");
    expect(t).toContain("03:05 (Ethiopia time)");
    expect(t).toContain("database 5 MB, photos less than 1 MB");
    expect(t).toContain("Locked with a password: yes");
    expect(t).toContain("Second copy in another place: yes");
  });
  it("warns when there is no password or the second copy does not work", () => {
    const t = reportText({ ...base, locked: false, copy: "failed" });
    expect(t).toContain("Locked with a password: NO");
    expect(t).toContain("Second copy in another place: NOT working");
    expect(reportText({ ...base, locked: true, copy: "off" })).toContain("not set up");
  });
  it("only the real database is sent, never the demo or the photos", () => {
    expect(
      realDumps(["cargoms_1.dump.gpg", "cargoms_demo_1.dump.gpg", "photos-uploads_1.tar.gz.gpg", "cargoms_2.dump"]),
    ).toEqual(["cargoms_1.dump.gpg", "cargoms_2.dump"]);
  });
});

describe("second backup copy (in another place)", () => {
  const good = { ok: true, lastGoodAt: "2026-12-16T03:00:00Z" };
  it("not set up: off, no warning", async () => {
    expect((await backupStatus(dir(good), now)).copy).toBe("off");
    expect((await backupStatus(dir({ ...good, copy: "off" }), now)).copy).toBe("off");
  });
  it("sent 9 hours ago: ok", async () => {
    const s = await backupStatus(dir({ ...good, copy: "ok", copyGoodAt: "2026-12-16T03:00:00Z" }), now);
    expect(s.copy).toBe("ok");
    expect(s.copyHoursAgo).toBe(9);
  });
  it("last try failed, but a good copy is still recent: failed", async () => {
    expect((await backupStatus(dir({ ...good, copy: "failed", copyGoodAt: "2026-12-16T03:00:00Z" }), now)).copy).toBe(
      "failed",
    );
  });
  it("set up but never worked: old", async () => {
    expect((await backupStatus(dir({ ...good, copy: "failed", copyGoodAt: "" }), now)).copy).toBe("old");
  });
  it("no good second copy for 2 days: old", async () => {
    expect((await backupStatus(dir({ ...good, copy: "ok", copyGoodAt: "2026-12-14T03:00:00Z" }), now)).copy).toBe(
      "old",
    );
  });
  it("the main backup state does not change because of the second copy", async () => {
    expect((await backupStatus(dir({ ...good, copy: "failed", copyGoodAt: "" }), now)).state).toBe("ok");
  });
});
