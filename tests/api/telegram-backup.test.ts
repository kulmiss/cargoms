// Backups and more alerts on Telegram (src/modules/outside-alerts/backup-report.ts, src/modules/watchdog/jobs.ts).
// Telegram is FAKE here (tests/api/fake-twilio.ts). The test app reads its backup folder from BACKUP_DIR
// (scripts/test-server.sh); on the staging copy it is the staging-backups folder (TEST_BACKUP_DIR).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { existsSync, readFileSync, rmSync, truncateSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { BASE, call, login, PHONES } from "./helpers";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";
import { testDb } from "./db";

const DIR = process.env.TEST_BACKUP_DIR ?? join(process.env.TMPDIR ?? tmpdir(), "cargoms-test-backups");
const STATUS = join(DIR, "last-backup.json");
const made: string[] = [];
let before: string | null = null;

const runJobs = () => fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
const backupMessages = () => fake.telegram.filter((t) => t.text.includes("the daily backup worked"));
let n = 0;
/** Writes a "good backup" like docker/backup.sh does: the files and last-backup.json. Each one is a new backup. */
function newBackup(o: { locked: boolean; files: Record<string, string | number>; copy?: string }) {
  const at = new Date(Date.now() - 60_000 + n++ * 1000).toISOString();
  for (const [name, content] of Object.entries(o.files)) {
    const p = join(DIR, name);
    made.push(p);
    writeFileSync(p, typeof content === "string" ? content : "");
    if (typeof content === "number") truncateSync(p, content);
  }
  rmSync(STATUS, { force: true }); // on the staging copy the file belongs to the backup box
  writeFileSync(
    STATUS,
    JSON.stringify({
      ok: true,
      at,
      lastGoodAt: at,
      files: Object.keys(o.files).join(" "),
      locked: o.locked,
      copy: o.copy ?? "off",
      copyGoodAt: o.copy === "ok" ? at : "",
    }),
  );
}

beforeAll(async () => {
  await startFakeTwilio();
  before = existsSync(STATUS) ? readFileSync(STATUS, "utf8") : null;
});
afterAll(async () => {
  for (const p of made) rmSync(p, { force: true });
  // Put the folder back as it was, and say "already told", so the tests after this one get no backup messages.
  rmSync(STATUS, { force: true });
  if (before) writeFileSync(STATUS, before);
  const at = before ? (JSON.parse(before).at as string) : "";
  const value = { at, message: true, file: true, tries: 1 };
  await testDb.setting.upsert({
    where: { key: "_backupReport" },
    create: { key: "_backupReport", value },
    update: { value },
  });
  const o = await login(PHONES.owner);
  await call(o, "PATCH", "/settings", { backupOnTelegram: { message: true, file: true }, watchOnTelegram: true });
  await testDb.alert.deleteMany({ where: { key: { startsWith: "wd:lock:" } } });
  await stopFakeTwilio();
});

describe("the daily backup on Telegram", () => {
  it("is on at first: the message and the file", async () => {
    const o = await login(PHONES.owner);
    const s = (await call(o, "GET", "/settings")).data;
    expect(s.settings.backupOnTelegram).toEqual({ message: true, file: true });
    expect(s.settings.watchOnTelegram).toBe(true);
  });

  it("a good locked backup: everyone gets ONE message, and ONE person gets the locked database file", async () => {
    fake.mode = "ok";
    fake.telegram.length = 0;
    fake.files.length = 0;
    newBackup({
      locked: true,
      copy: "ok",
      files: {
        "cargoms_test_2026-12-23_0300.dump.gpg": "LOCKED-REAL-DATABASE",
        "cargoms_demo_2026-12-23_0300.dump.gpg": "LOCKED-DEMO",
        "photos-uploads_2026-12-23_0300.tar.gz.gpg": "LOCKED-PHOTOS",
      },
    });
    await Promise.all([runJobs(), runJobs()]);
    await runJobs();
    expect(
      backupMessages()
        .map((t) => t.chat)
        .sort(),
    ).toEqual(["111", "222"]);
    const text = backupMessages()[0].text;
    expect(text).toContain("Locked with a password: yes");
    expect(text).toContain("Second copy in another place: yes");
    expect(text).toContain("Ethiopia time");
    // The file: only the real database (not the demo, not the photos), to the first person only.
    expect(fake.files.map((f) => [f.chat, f.name])).toEqual([["111", "cargoms_test_2026-12-23_0300.dump.gpg"]]);
    expect(fake.files[0].body).toBe("LOCKED-REAL-DATABASE");
    expect(fake.files[0].caption).toContain("locked");
    // The Settings page knows the files are locked.
    const o = await login(PHONES.owner);
    expect((await call(o, "GET", "/settings")).data.backupLocked).toBe(true);
    expect((await call(o, "GET", "/watchdog")).data.health.backup).toMatchObject({ locked: true, copy: "ok" });
  });

  it("a backup with NO password: the file is never sent, and the message says why", async () => {
    fake.telegram.length = 0;
    fake.files.length = 0;
    newBackup({ locked: false, files: { "cargoms_test_2026-12-23_0400.dump": "OPEN-CUSTOMER-DATA" } });
    await runJobs();
    await runJobs();
    expect(fake.files).toHaveLength(0);
    expect(backupMessages()).toHaveLength(2);
    expect(backupMessages()[0].text).toContain("Locked with a password: NO");
    expect(backupMessages()[0].text).toContain("The file is NOT sent here, because it has no password");
    expect(backupMessages()[0].text).toContain("Second copy in another place: not set up");
  });

  it("a file over 50 MB is not sent, and the message says so", async () => {
    fake.telegram.length = 0;
    fake.files.length = 0;
    newBackup({ locked: true, files: { "cargoms_test_2026-12-23_0500.dump.gpg": 60 * 1024 * 1024 } });
    await runJobs();
    expect(fake.files).toHaveLength(0);
    expect(backupMessages()[0].text).toContain("too big for Telegram (60 MB");
  });

  it("Telegram is down: nothing is lost, it is sent at the next try, one time", async () => {
    fake.telegram.length = 0;
    fake.files.length = 0;
    fake.mode = "down";
    newBackup({ locked: true, files: { "cargoms_test_2026-12-23_0600.dump.gpg": "LOCKED-LATER" } });
    await runJobs();
    expect(backupMessages()).toHaveLength(0);
    expect(fake.files).toHaveLength(0);
    fake.mode = "ok";
    await runJobs();
    await runJobs();
    expect(backupMessages()).toHaveLength(2);
    expect(fake.files.map((f) => f.body)).toEqual(["LOCKED-LATER"]);
  });

  it("one person blocked the bot: the others get the message one time, not every 10 minutes", async () => {
    fake.telegram.length = 0;
    fake.wrongChats = ["222"];
    newBackup({ locked: true, files: { "cargoms_test_2026-12-23_0630.dump.gpg": "LOCKED" } });
    try {
      await runJobs();
      await runJobs();
      await runJobs();
    } finally {
      fake.wrongChats = [];
    }
    expect(backupMessages().map((t) => t.chat)).toEqual(["111"]);
  });

  it("the owner can turn the file off, or both off", async () => {
    const o = await login(PHONES.owner);
    expect((await call(o, "PATCH", "/settings", { backupOnTelegram: { message: true, file: false } })).status).toBe(
      200,
    );
    fake.telegram.length = 0;
    fake.files.length = 0;
    newBackup({ locked: true, files: { "cargoms_test_2026-12-23_0700.dump.gpg": "LOCKED" } });
    await runJobs();
    expect(backupMessages()).toHaveLength(2);
    expect(backupMessages()[0].text).not.toContain("next message");
    expect(fake.files).toHaveLength(0);
    expect((await call(o, "PATCH", "/settings", { backupOnTelegram: { message: false, file: false } })).status).toBe(
      200,
    );
    fake.telegram.length = 0;
    newBackup({ locked: true, files: { "cargoms_test_2026-12-23_0800.dump.gpg": "LOCKED" } });
    await runJobs();
    expect(backupMessages()).toHaveLength(0);
    expect(fake.files).toHaveLength(0);
    // Only the file, no message.
    expect((await call(o, "PATCH", "/settings", { backupOnTelegram: { message: false, file: true } })).status).toBe(
      200,
    );
    newBackup({ locked: true, files: { "cargoms_test_2026-12-23_0900.dump.gpg": "ONLY-FILE" } });
    await runJobs();
    expect(backupMessages()).toHaveLength(0);
    expect(fake.files.map((f) => f.body)).toEqual(["ONLY-FILE"]);
    await call(o, "PATCH", "/settings", { backupOnTelegram: { message: true, file: true } });
  });

  it("a counter worker cannot change these settings", async () => {
    const c = await login(PHONES.boleCounter);
    expect((await call(c, "PATCH", "/settings", { backupOnTelegram: { message: false, file: false } })).status).toBe(
      403,
    );
  });
});

describe("more alerts on Telegram: locked accounts", () => {
  // Only this worker: other test files lock other accounts too.
  let name = "";
  const said = () => fake.telegram.filter((t) => t.text.includes(`Account locked: ${name}`));
  const lock = async (on: boolean) => {
    const u = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.direDriver } });
    name = u.name;
    await testDb.alert.deleteMany({ where: { key: `wd:lock:${u.id}` } });
    await testDb.user.updateMany({ where: { phone: PHONES.direDriver }, data: { lockedAt: on ? new Date() : null } });
  };

  it("an account is locked: one message for each person, not again at the next check", async () => {
    fake.mode = "ok";
    await lock(true);
    try {
      fake.telegram.length = 0;
      await runJobs();
      expect(
        said()
          .map((t) => t.chat)
          .sort(),
      ).toEqual(["111", "222"]);
      expect(said()[0].text).toContain("Too many wrong passwords");
      fake.telegram.length = 0;
      await runJobs();
      expect(said()).toHaveLength(0);
    } finally {
      await lock(false);
    }
  });

  it("turned off in Settings: the alert stays in the app, but no Telegram message", async () => {
    const o = await login(PHONES.owner);
    expect((await call(o, "PATCH", "/settings", { watchOnTelegram: false })).status).toBe(200);
    await lock(true);
    try {
      fake.telegram.length = 0;
      await runJobs();
      expect(said()).toHaveLength(0);
      expect(await testDb.alert.count({ where: { title: `Account locked: ${name}` } })).toBeGreaterThan(0);
    } finally {
      await lock(false);
      await call(o, "PATCH", "/settings", { watchOnTelegram: true });
    }
  });
});
