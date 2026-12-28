// The alert "The daily backup is not working": only for the super admin, one time, and not too early.
// The test writes last-backup.json itself, like docker/backup.sh does. Telegram is FAKE.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { existsSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { BASE, call, login, PHONES } from "./helpers";
import { fake, startFakeTwilio, stopFakeTwilio } from "./fake-twilio";
import { testDb } from "./db";
import type { Alert } from "./types";

const DIR = process.env.TEST_BACKUP_DIR ?? join(process.env.TMPDIR ?? tmpdir(), "cargoms-test-backups");
const STATUS = join(DIR, "last-backup.json");
const KEY = "_openProblems";
const TITLE = "The daily backup is not working";
const MIN = 60_000;
let before: string | null = null;

const said = (words: string) => fake.telegram.filter((t) => t.chat === "111" && t.text.includes(words)).length;
const check = async () => {
  fake.telegram.length = 0;
  const r = await fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
  expect(r.status).toBe(200);
};
const lastGood = (hoursAgo: number) => {
  rmSync(STATUS, { force: true }); // on the staging copy the file belongs to the backup box
  const at = new Date(Date.now() - hoursAgo * 36e5).toISOString();
  writeFileSync(STATUS, JSON.stringify({ ok: true, at, lastGoodAt: at, files: "", copy: "off" }));
};
type Saved = Record<string, { since: number; seen: number; toldAt: number }>;
/** Changes what the system remembers about the problem, so the test does not have to wait. */
const remember = async (change: (b: Saved[string]) => void) => {
  const row = await testDb.setting.findUniqueOrThrow({ where: { key: KEY } });
  const v = row.value as Saved;
  change(v.backup);
  await testDb.setting.update({ where: { key: KEY }, data: { value: v } });
};
const clean = async () => {
  await testDb.alert.deleteMany({ where: { key: { in: ["outside:backup", "health:backup"] } } });
  await testDb.setting.deleteMany({ where: { key: KEY } });
};
const inBell = async (phone: string) => {
  const t = await login(phone);
  // With a search: without it, only the 60 newest alerts come.
  const bell = (await call(t, "GET", "/alerts?q=daily%20backup")).data.alerts as Alert[];
  return bell.filter((a) => a.title === TITLE).length;
};

beforeAll(async () => {
  await startFakeTwilio();
  fake.mode = "ok";
  before = existsSync(STATUS) ? readFileSync(STATUS, "utf8") : null;
  await clean();
});
afterAll(async () => {
  rmSync(STATUS, { force: true });
  if (before) writeFileSync(STATUS, before);
  await clean();
  await stopFakeTwilio();
});

describe("the backup alert", () => {
  it("the computer just woke up with an old backup: nobody hears it yet", async () => {
    lastGood(32);
    await check();
    expect(said(TITLE)).toBe(0);
    expect(await inBell(PHONES.superAdmin)).toBe(0);
  });

  it("still broken after 30 minutes: one alert for the super admin, none for the owner", async () => {
    await remember((b) => (b.since -= 31 * MIN));
    await check();
    expect(said(TITLE)).toBe(1);
    expect(await inBell(PHONES.superAdmin)).toBe(1);
    expect(await inBell(PHONES.owner)).toBe(0);
    const o = await login(PHONES.owner);
    const page = (await call(o, "GET", "/watchdog")).data.alerts as Alert[];
    expect(page.some((a) => a.title === TITLE)).toBe(false);
  });

  it("7 hours later, still broken: Telegram says it again, the bell does not", async () => {
    await remember((b) => (b.toldAt -= 7 * 60 * MIN));
    await testDb.alert.updateMany({
      where: { key: "outside:backup" },
      data: { createdAt: new Date(Date.now() - 7 * 36e5) },
    });
    await check();
    expect(said(TITLE)).toBe(1);
    expect(await inBell(PHONES.superAdmin)).toBe(1);
  });

  it("the computer sleeps for a day and wakes up: nothing new, and also not 'fixed now'", async () => {
    await remember((b) => {
      for (const k of ["since", "seen", "toldAt"] as const) b[k] -= 24 * 60 * MIN;
    });
    await check();
    expect(said("daily backup")).toBe(0);
  });

  it("the backup works again: 'fixed now'. A new problem later is a new alert", async () => {
    lastGood(0);
    await check();
    expect(said("The daily backup works again")).toBe(1);
    lastGood(40);
    await check();
    await remember((b) => (b.since -= 31 * MIN));
    await check();
    expect(await inBell(PHONES.superAdmin)).toBe(2);
  });
});
