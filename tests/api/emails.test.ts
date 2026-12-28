// Emails for reports and alerts. The email company is FAKE here (fake-email.ts): nothing goes to a real person.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import ExcelJS from "exceljs";
import { BASE, branch, call, login, loginWithCode, mustSave, PASSWORD, PHONES, sleep } from "./helpers";
import { testDb } from "./db";
import { inbox, startFakeEmail, stopFakeEmail } from "./fake-email";

const SECRET = "abcd efgh ijkl mnop"; // like Google shows an App password
const account = {
  on: true,
  provider: "gmail",
  host: "evil.example.com", // a quick choice brings its own server: this one is not used
  port: 25,
  user: "",
  password: SECRET,
  from: "Sender@Example.com",
  fromName: "Cargo Reports",
  replyTo: "office@example.com",
};
const OWNER = "owner@example.com";
const ADMIN = "admin@example.com";
const BOLE = "bole@example.com";
const DIRE = "dire@example.com";
const COUNTER = "counter@example.com";

const setEmail = (phone: string, email: string | null, emailOff: string[] = []) =>
  testDb.user.updateMany({ where: { phone }, data: { email, emailOff } });
const runJobs = async () => {
  const r = await fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
  expect(r.status).toBe(200);
};
const mailsTo = (to: string, subject: string | RegExp) =>
  inbox.mails.filter(
    (m) => m.to === to && (typeof subject === "string" ? m.subject.includes(subject) : subject.test(m.subject)),
  );
/** Everybody who got this email. (The app also sends its own reports in between, so not all emails are counted.) */
const whoGot = (subject: string) =>
  inbox.mails
    .filter((m) => m.subject.includes(subject))
    .map((m) => m.to)
    .sort();
/** Emails go out on their own, so the test waits a little. */
async function waitFor(to: string, subject: string | RegExp) {
  for (let i = 0; i < 50; i++) {
    const m = mailsTo(to, subject)[0];
    if (m) return m;
    await sleep(200);
  }
  throw new Error(
    `No email to ${to} about ${subject}. Came: ${inbox.mails.map((m) => `${m.to}: ${m.subject}`).join(" | ")}`,
  );
}
const settle = () => sleep(1500); // long enough for an email that should NOT come
const admin = () => login(PHONES.superAdmin);
const saveAccount = async (change: Partial<typeof account> = {}) =>
  call(await admin(), "PUT", "/settings/email", { ...account, ...change });
const forget = async () => {
  await testDb.emailLog.deleteMany({});
  inbox.mails.length = 0;
  inbox.mode = "ok";
};

beforeAll(async () => {
  await startFakeEmail();
  await testDb.setting.deleteMany({ where: { key: "email" } });
  await forget();
  await setEmail(PHONES.superAdmin, ADMIN);
  await setEmail(PHONES.owner, OWNER);
  await setEmail(PHONES.boleManager, BOLE);
  await setEmail(PHONES.direManager, DIRE);
  await setEmail(PHONES.boleCounter, COUNTER);
});
afterAll(async () => {
  await call(await admin(), "DELETE", "/settings/email");
  await testDb.user.updateMany({ data: { email: null, emailOff: [] } });
  await testDb.setting.deleteMany({ where: { key: { in: ["email", "accountantEmail"] } } });
  await testDb.emailLog.deleteMany({});
  await stopFakeEmail();
});

describe("Settings > Email", () => {
  it("only the super admin can open, change, test or read the list", async () => {
    for (const who of [PHONES.owner, PHONES.boleManager, PHONES.boleCounter]) {
      const t = await login(who);
      for (const [m, p, b] of [
        ["GET", "/settings/email"],
        ["PUT", "/settings/email", account],
        ["DELETE", "/settings/email"],
        ["POST", "/settings/email/test", { to: OWNER }],
        ["GET", "/settings/email/log"],
        ["POST", "/settings/email/log/x"],
      ] as const)
        expect((await call(t, m, p, b)).status, `${who} ${m} ${p}`).toBe(403);
    }
    expect((await call(null, "GET", "/settings/email")).status).toBe(401);
  });

  it("wrong input is refused with clear words", async () => {
    for (const [bad, words] of [
      [{ from: "hello" }, /not an email address/],
      [{ from: "" }, /email address that sends/],
      [{ password: "" }, /App password/],
      [{ provider: "other", host: "localhost", user: "x" }, /smtp\.company\.com/],
      [{ provider: "other", host: "127.0.0.1", user: "x" }, /smtp\.company\.com/],
      [{ provider: "brevo", user: "" }, /type the login/],
      [{ fromName: "A\r\nBcc: x@example.com" }, /can not have/],
    ] as const) {
      const r = await saveAccount(bad);
      expect(r.status, JSON.stringify(bad)).toBe(400);
      expect(r.data.error).toMatch(words);
    }
    expect((await call(await admin(), "GET", "/settings/email")).data).toMatchObject({ saved: false, ready: false });
  });

  it("the password is saved locked, and never comes back", async () => {
    const r = await saveAccount();
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ saved: true, hasPassword: true, ready: true, host: "smtp.gmail.com", port: 465 });
    expect(r.data.user).toBe("sender@example.com");
    const words = (v: unknown) => JSON.stringify(v, (_, x) => (typeof x === "bigint" ? String(x) : x));
    const seen = words([
      r.data,
      (await call(await admin(), "GET", "/settings/email")).data,
      (await call(await admin(), "GET", "/settings")).data,
      await testDb.setting.findUnique({ where: { key: "email" } }),
      await testDb.activityLog.findMany({ where: { entityId: "email" } }),
    ]);
    for (const p of [SECRET, SECRET.replace(/ /g, "")]) expect(seen).not.toContain(p);
  });

  it("an empty password keeps the saved one, but only for the same account", async () => {
    expect((await saveAccount({ password: "", fromName: "New name" })).status).toBe(200);
    expect((await saveAccount({ password: "", from: "other@example.com" })).status).toBe(400);
    expect((await saveAccount({ password: "", provider: "hostinger" })).status).toBe(400);
  });

  it("the test button: a good test, and easy words when the login is wrong", async () => {
    const t = await admin();
    const test = () => call(t, "POST", "/settings/email/test", { to: "me@example.com" });
    expect((await test()).data).toEqual({ ok: true });
    const m = mailsTo("me@example.com", "Test: emails work")[0];
    expect(m.from).toBe("sender@example.com");
    expect(m.login).toBe(`sender@example.com:${SECRET.replace(/ /g, "")}`);
    expect(m.raw).toMatch(/^From: "?New name"? <sender@example.com>/m);
    expect(m.raw).toMatch(/^Reply-To: office@example.com/m);
    // The logo is inside the email, and it is small.
    expect(m.raw).toMatch(/^Content-Id: <company-logo>/im);
    expect(m.raw.length).toBeLessThan(40_000);
    inbox.mode = "login";
    expect((await test()).data).toMatchObject({ ok: false, error: expect.stringContaining("App password") });
    inbox.mode = "down";
    expect((await test()).data).toMatchObject({ ok: false, error: expect.stringMatching(/server/) });
    inbox.mode = "ok";
    // Emails OFF: a test still works, other emails do not go out.
    await saveAccount({ on: false });
    expect((await test()).data).toEqual({ ok: true });
    await saveAccount();
  });

  it("the list shows sent and failed, and a failed one can be sent again", async () => {
    await forget();
    const t = await admin();
    inbox.mode = "address";
    await call(t, "POST", "/settings/email/test", { to: "nobody@example.com" });
    inbox.mode = "ok";
    const list = (await call(t, "GET", "/settings/email/log?failed=1")).data;
    expect(list.failed).toBe(1);
    expect(list.emails[0]).toMatchObject({ to: "nobody@example.com", status: "FAILED" });
    expect(Object.keys(list.emails[0])).not.toContain("html");
    expect((await call(t, "POST", `/settings/email/log/${list.emails[0].id}`)).status).toBe(200);
    await waitFor("nobody@example.com", "Test");
    expect((await call(t, "POST", `/settings/email/log/${list.emails[0].id}`)).status).toBe(409);
  });
});

describe("addresses of the workers", () => {
  beforeEach(forget);

  it("the form of a worker saves an address, and the person gets a hello", async () => {
    const o = await login(PHONES.owner);
    const u = await testDb.user.findUniqueOrThrow({ where: { phone: PHONES.piassaManager } });
    expect((await call(o, "PATCH", `/users/${u.id}`, { email: "not an email" })).status).toBe(400);
    expect((await call(o, "PATCH", `/users/${u.id}`, { email: " Piassa@Example.com " })).status).toBe(200);
    const m = await waitFor("piassa@example.com", "now gets emails");
    expect(m.text).toContain("Morning report");
    expect(m.text).not.toContain("Weekly report");
    // The old address hears that it stops.
    expect((await call(o, "PATCH", `/users/${u.id}`, { email: "" })).status).toBe(200);
    await waitFor("piassa@example.com", "no more emails");
    // Saving something else does not touch the address.
    await setEmail(PHONES.piassaManager, "piassa@example.com");
    await call(o, "PATCH", `/users/${u.id}`, { name: u.name });
    expect((await testDb.user.findUniqueOrThrow({ where: { id: u.id } })).email).toBe("piassa@example.com");
    await setEmail(PHONES.piassaManager, null);
  });

  it("My emails: each person sees only the own choices; safety emails stay on", async () => {
    const o = await login(PHONES.owner);
    const mine = (await call(o, "GET", "/me/emails")).data;
    expect(mine.email).toBe(OWNER);
    const keys = mine.kinds.map((k: { key: string }) => k.key);
    expect(keys).toContain("weekly");
    expect(keys).not.toContain("system");
    const r = await call(o, "PUT", "/me/emails", { email: OWNER, off: ["weekly", "login"] });
    expect(r.status).toBe(200);
    const on = Object.fromEntries(r.data.kinds.map((k: { key: string; on: boolean }) => [k.key, k.on]));
    expect(on).toMatchObject({ weekly: false, morning: true, login: true });
    await setEmail(PHONES.owner, OWNER);
    // A counter worker gets no emails.
    const c = await login(PHONES.boleCounter);
    expect((await call(c, "GET", "/me/emails")).data.kinds).toEqual([]);
    expect((await call(c, "PUT", "/me/emails", { email: COUNTER, off: [] })).status).toBe(403);
  });

  it("the accountant: the owner types the address", async () => {
    const o = await login(PHONES.owner);
    expect((await call(o, "PATCH", "/settings", { accountantEmail: "nope" })).status).toBe(400);
    expect((await call(o, "PATCH", "/settings", { accountantEmail: "books@example.com" })).status).toBe(200);
    await waitFor("books@example.com", "monthly money and VAT");
    expect(
      (await call(await login(PHONES.boleManager), "PATCH", "/settings", { accountantEmail: "x@y.com" })).status,
    ).toBe(403);
  });
});

describe("alerts by email", () => {
  beforeEach(forget);

  it("a refund that waits: only the owner, one time", async () => {
    const c = await login(PHONES.boleCounter);
    const s = await mustSave(c);
    const ask = await call(await login(PHONES.boleManager), "POST", "/requests", {
      type: "REFUND",
      shipmentId: s.id,
      reason: "Customer <b>asked</b>",
    });
    expect(ask.status).toBe(200);
    const m = await waitFor(OWNER, s.code);
    expect(m.subject).toBe(`Refund waits for your answer: ${s.code}`);
    expect(m.text).toContain("ETB");
    expect(m.raw).toContain("&#60;b&#62;asked"); // shown as it was typed, never a part of the page
    await settle();
    expect(whoGot("Refund")).toEqual([OWNER]);
  });

  it("the money is not right: the owner and the manager of this branch, nobody else", async () => {
    const m = await login(PHONES.boleManager);
    const bole = await branch("Bole");
    await mustSave(await login(PHONES.boleCounter));
    const day = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
    await testDb.moneyCheck.deleteMany({ where: { branchId: bole.id, dayKey: day } });
    type Line = { expected: number };
    const lines = (await call(m, "GET", `/money-check?day=${day}`)).data.lines as Line[];
    const counted = lines.map((l, i) => ({ ...l, counted: l.expected - (i ? 0 : 7) }));
    expect((await call(m, "PUT", "/money-check", { day, lines: counted })).status).toBe(200);
    const done = await call(m, "POST", "/money-check/confirm", { day, seen: counted, note: "7 birr gone" });
    expect(done.data).toMatchObject({ hasDiff: true });
    expect((await waitFor(OWNER, "Money is not right at Bole")).text).toContain("7 birr gone");
    await waitFor(BOLE, "Money is not right at Bole");
    await settle();
    expect(whoGot("Money is not right")).toEqual([BOLE, OWNER]);
    await testDb.moneyCheck.deleteMany({ where: { branchId: bole.id, dayKey: day } });
  });

  it("a login from a new device: only the person, only the first time", async () => {
    await testDb.knownDevice.deleteMany({});
    // Two logins of the app from one kind of phone.
    const web = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36" };
    expect((await loginWithCode(PHONES.owner, PASSWORD, undefined, web)).status).toBe(200);
    const m = await waitFor(OWNER, "New login to your account");
    expect(m.text).toContain("Change your password now");
    await settle();
    expect(whoGot("New login")).toEqual([OWNER]);
  });

  it("a new version: only the super admin, one email for each version", async () => {
    const out = join(
      process.env.TEST_CONTROL_DIR ?? join(process.env.TMPDIR ?? tmpdir(), "cargoms-test-control"),
      "out",
    );
    writeFileSync(
      join(out, "version"),
      `current=${"a".repeat(40)}\nnewest=${"c".repeat(40)}\ncheckedAt=${new Date().toISOString()}\nproblem=\n`,
    );
    try {
      await runJobs();
      await waitFor(ADMIN, "new version");
      await runJobs();
      await settle();
      expect(mailsTo(ADMIN, "new version")).toHaveLength(1);
      expect(mailsTo(OWNER, "new version")).toHaveLength(0);
    } finally {
      rmSync(join(out, "version"), { force: true });
    }
  });

  it("the backup does not work: only the super admin, after 30 minutes, one time, and again when it works", async () => {
    const file = join(
      process.env.TEST_BACKUP_DIR ?? join(process.env.TMPDIR ?? tmpdir(), "cargoms-test-backups"),
      "last-backup.json",
    );
    const was = existsSync(file) ? readFileSync(file, "utf8") : null;
    const lastGood = (hoursAgo: number) => {
      rmSync(file, { force: true });
      const at = new Date(Date.now() - hoursAgo * 36e5).toISOString();
      writeFileSync(file, JSON.stringify({ ok: true, at, lastGoodAt: at, files: "", copy: "off" }));
    };
    const key = "_openProblems";
    await testDb.setting.deleteMany({ where: { key } });
    try {
      lastGood(40);
      await runJobs();
      await settle();
      expect(mailsTo(ADMIN, "backup")).toHaveLength(0);
      const row = await testDb.setting.findUniqueOrThrow({ where: { key } });
      const v = row.value as Record<string, { since: number }>;
      v.backup.since -= 31 * 60_000;
      await testDb.setting.update({ where: { key }, data: { value: v } });
      await runJobs();
      await waitFor(ADMIN, "Problem: The daily backup is not working");
      await runJobs();
      await settle();
      expect(mailsTo(ADMIN, "backup")).toHaveLength(1);
      lastGood(0);
      await runJobs();
      await waitFor(ADMIN, "Fixed now: The daily backup works again");
      await runJobs();
      await settle();
      expect(mailsTo(ADMIN, "backup")).toHaveLength(2);
      expect(inbox.mails.filter((m) => m.to !== ADMIN && /backup/i.test(m.subject))).toEqual([]);
    } finally {
      rmSync(file, { force: true });
      if (was) writeFileSync(file, was);
      await testDb.setting.deleteMany({ where: { key } });
      await testDb.alert.deleteMany({ where: { key: "outside:backup" } });
    }
  });
});

describe("the list that sends", () => {
  beforeEach(forget);
  const put = (d: Record<string, unknown> = {}) =>
    testDb.emailLog.create({
      data: { kind: "TEST", to: "q@example.com", subject: "Waiting", html: "<p>x</p>", text: "x", ...d },
    });
  const row = (id: string) => testDb.emailLog.findUniqueOrThrow({ where: { id } });

  it("no internet: it waits and tries again later. Nothing is lost", async () => {
    inbox.mode = "down";
    const { id } = await put();
    await runJobs();
    expect(await row(id)).toMatchObject({ status: "WAITING", tries: 1 });
    expect((await row(id)).nextTryAt.getTime()).toBeGreaterThan(Date.now() + 30_000);
    inbox.mode = "ok";
    await testDb.emailLog.update({ where: { id }, data: { nextTryAt: new Date() } });
    await runJobs();
    expect(await row(id)).toMatchObject({ status: "SENT", error: null });
  });

  it("a wrong password: it stops after the first tries, and the super admin sees it in the bell", async () => {
    await testDb.alert.deleteMany({ where: { type: "email_failed" } });
    inbox.mode = "login";
    for (let i = 0; i < 6; i++) await put();
    await runJobs();
    await runJobs(); // the next minute: it does not try again yet
    const tried = await testDb.emailLog.count({ where: { tries: { gt: 0 } } });
    expect(tried).toBeLessThanOrEqual(2);
    expect(await testDb.emailLog.count({ where: { status: "FAILED" } })).toBe(0);
    const alerts = async (phone: string) =>
      (await call(await login(phone), "GET", "/alerts?q=Emails%20could")).data.alerts.length;
    expect(await alerts(PHONES.superAdmin)).toBe(1);
    expect(await alerts(PHONES.owner)).toBe(0);
    await testDb.alert.deleteMany({ where: { type: "email_failed" } });
    // The super admin repairs the password: now they all go out.
    inbox.mode = "ok";
    await saveAccount({ password: "a new app password" });
    await runJobs();
    expect(mailsTo("q@example.com", "Waiting")).toHaveLength(6);
  });

  it("two runs at the same moment send an email one time. A very old email is not sent", async () => {
    await put();
    const old = await put({ to: "old@example.com", createdAt: new Date(Date.now() - 25 * 36e5) });
    await Promise.all([runJobs(), runJobs(), runJobs()]);
    await settle();
    expect(mailsTo("q@example.com", "Waiting")).toHaveLength(1);
    expect(mailsTo("old@example.com", "Waiting")).toHaveLength(0);
    expect((await row(old.id)).status).toBe("FAILED");
  });
});

// The clock of the app can not be changed. So these tests run the report job here, with their own time.
describe("reports by email", () => {
  type Reports = typeof import("@/modules/email/reports");
  let reports: Reports;
  let sendDue: () => Promise<string>;
  const NOW = new Date("2027-02-01T05:00:00Z"); // Monday and day 1, 8:00 in Ethiopia: all three are due

  beforeAll(async () => {
    process.env.DATABASE_URL =
      process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/cargoms_test";
    process.env.SETTINGS_KEY = "test-settings-key-for-tests-only-0123456789";
    process.env.SMTP_TEST_ADDRESS = "127.0.0.1:4011";
    reports = await import("@/modules/email/reports");
    ({ sendDue } = await import("@/modules/email/queue"));
    const { saveEmailConfig } = await import("@/modules/email/config");
    await forget();
    await saveEmailConfig({
      on: true,
      provider: "gmail",
      host: "smtp.gmail.com",
      port: 465,
      user: "sender@example.com",
      password: "x",
      from: "sender@example.com",
      fromName: "",
      replyTo: "",
    });
    await testDb.setting.upsert({
      where: { key: "accountantEmail" },
      create: { key: "accountantEmail", value: "books@example.com" },
      update: { value: "books@example.com" },
    });
  });

  it("everybody gets only the own reports, one time", async () => {
    await setEmail(PHONES.direManager, DIRE, ["morning"]); // turned it off
    await reports.emailReports(NOW);
    await reports.emailReports(NOW);
    await sendDue();
    await settle();
    const got = inbox.mails.map((m) => `${m.to} ${m.subject.split(":")[0]}`).sort();
    expect(got).toEqual([
      `${BOLE} Morning report`,
      "books@example.com Money and VAT",
      `${OWNER} Money and VAT`,
      `${OWNER} Morning report`,
      `${OWNER} Weekly report`,
    ]);
    expect(mailsTo(BOLE, "Morning")[0].subject).toContain("(Bole)");
    // Before 7:00 nothing is made.
    await testDb.emailLog.deleteMany({});
    expect(await reports.emailReports(new Date("2027-02-01T03:00:00Z"))).toBe("nothing new");
    await setEmail(PHONES.direManager, DIRE);
  });

  it("the numbers are the same as on the Reports page, and the files open", async () => {
    const { peopleFor } = await import("@/modules/email/people");
    const day = (ago: number) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
    const [from, to] = [day(20), day(0)];
    const owner = (await peopleFor("monthly")).find((p) => p.email === OWNER)!.user;
    const mail = await reports.makeReport({ kind: "monthly", key: "x", from, to }, owner);
    const web = (await call(await login(PHONES.owner), "GET", `/reports/money?from=${from}&to=${to}`)).data;
    const page = (web.report ?? web) as { rows: Record<string, number | string | boolean>[] };
    const totals = page.rows.filter((r) => !r._total && r.currency === "ETB").reduce((t, r) => t + Number(r.net), 0);
    expect(totals).toBeGreaterThan(0);
    expect(mail.text.replace(/,/g, "")).toContain(String(Math.round(totals)));
    expect(mail.files!.map((f) => f.name)).toEqual([`monthly-${from}-to-${to}.xlsx`, `monthly-${from}-to-${to}.pdf`]);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Buffer.from(mail.files![0].data) as never);
    expect(book.worksheets.length).toBe(3);
    expect(Buffer.from(mail.files![1].data).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("a branch manager sees only the own branch, and gets no files (no right to download)", async () => {
    const { peopleFor } = await import("@/modules/email/people");
    const user = (await peopleFor("morning")).find((p) => p.email === BOLE)!.user;
    const day = new Date().toISOString().slice(0, 10);
    const mail = await reports.makeReport({ kind: "morning", key: "x", from: "2026-01-01", to: day }, user);
    expect(mail.files).toBeUndefined();
    expect(mail.text).not.toMatch(/Mekelle|Merkato/);
  });
});
