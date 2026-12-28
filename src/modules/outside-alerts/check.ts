// Outside alerts: tells the owner on Telegram when something important stops working,
// and again when it works again. Runs every 2 minutes (src/modules/jobs-extra.ts).
// It also sends a "heartbeat" (a small "I am alive" call) to an outside checker, like
// healthchecks.io. If the heartbeat stops (server off, no internet, app or database down),
// the outside checker sends the Telegram alert. See docs/ALERTS.md.
import { statfs } from "fs/promises";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { addAlert, SUPER_ADMIN_ONLY } from "@/lib/alerts";
import { backupStatus } from "@/lib/backup";
import { getSettings, companyName } from "@/lib/settings";
import { twilioReady } from "@/modules/messages/twilio";
import { emailProblem, rememberAdmins } from "@/modules/email/alerts";
import { sendTelegram, telegramReady } from "./telegram";
import { getTelegramConfig } from "./telegram-config";
import { findProblems, hasWaited, type Facts } from "./problems";

async function collectFacts(): Promise<Facts> {
  let dbOk = true;
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    dbOk = false;
  }
  const f: Facts = { dbOk, messages: null, backup: "unknown", backupHoursAgo: null, disk: null, errors: 0 };
  try {
    const s = await statfs(process.env.UPLOAD_DIR || process.cwd());
    const free = s.bavail * s.bsize;
    const total = s.blocks * s.bsize;
    f.disk = { freeGb: Math.round((free / 1e9) * 10) / 10, freePct: total ? Math.round((free / total) * 100) : 100 };
  } catch {}
  const bk = await backupStatus();
  f.backup = bk.state;
  f.backupHoursAgo = bk.hoursAgo;
  f.backupCopy = bk.copy;
  f.backupCopyHoursAgo = bk.copyHoursAgo;
  if (!dbOk) return f;
  // Read the Telegram bot on every good check, so it is known when the database stops (see telegram-config.ts).
  await getTelegramConfig();
  await rememberAdmins();
  if ((await isOn("messages")) && (await twilioReady())) {
    const since = new Date(Date.now() - 30 * 60_000);
    const [sent, failed, stuck] = await Promise.all([
      db.messageLog.count({ where: { status: "SENT", sentAt: { gte: since } } }),
      db.messageLog.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
      db.messageLog.count({
        where: {
          status: { in: ["WAITING", "SENDING"] },
          createdAt: { lt: new Date(Date.now() - 10 * 60_000), gte: new Date(Date.now() - 24 * 36e5) },
        },
      }),
    ]);
    f.messages = { sent, failed, stuck };
  }
  const last = await db.healthCheck.findFirst({
    where: { at: { gte: new Date(Date.now() - 10 * 60_000) } },
    orderBy: { at: "desc" },
    select: { errors: true },
  });
  f.errors = last?.errors ?? 0;
  return f;
}

const g = globalThis as unknown as { __cmsProblems?: Open; __cmsUnsaved?: boolean; __cmsCheck?: Promise<unknown> };
const REPEAT_HOURS = 6; // a problem that stays is sent again every 6 hours
const EMAIL_REPEAT_HOURS = 24; // by email only one time a day
/** A problem that comes, goes and comes again: at most one message in this time. */
const QUIET_MS = 30 * 60_000;
const SAVED = "_openProblems"; // the row in Setting

/**
 * The problems we know about. fixed = the text for "it works again". toldAt = when Telegram last took a message about
 * it. open = it is there now. told = this time it was told (so "fixed now" must be told too).
 * mailed and mailedAt = the same for the email, because one of the two can work while the other does not.
 * Only for the backup: since and seen = see hasWaited. bell = this time it is in the bell already.
 */
type OpenProblem = {
  fixed: string;
  open: boolean;
  told: boolean;
  toldAt: number;
  since?: number;
  seen?: number;
  bell?: boolean;
  mailed?: boolean;
  mailedAt?: number;
};
type Open = Record<string, OpenProblem>;

/**
 * It is kept in the database, so after a restart of the app the "fixed now" message still comes. In the memory too,
 * for when the database itself is the problem.
 */
async function readOpen(dbOk: boolean): Promise<Open> {
  if (dbOk && !g.__cmsUnsaved) {
    const row = await db.setting.findUnique({ where: { key: SAVED } });
    g.__cmsProblems = (row?.value as Open | undefined) ?? {};
  }
  return (g.__cmsProblems ??= {});
}

async function saveOpen(dbOk: boolean, now: Open, before: string) {
  g.__cmsProblems = now;
  if (JSON.stringify(now) === before && !g.__cmsUnsaved) return;
  g.__cmsUnsaved = true;
  if (!dbOk) return;
  await db.setting.upsert({ where: { key: SAVED }, create: { key: SAVED, value: now }, update: { value: now } });
  g.__cmsUnsaved = false;
}

async function siteName() {
  try {
    return companyName((await getSettings()).branding.name);
  } catch {
    return companyName();
  }
}

/** The job. Returns a short note for the Watchdog page. */
export function outsideCheck(facts?: Facts) {
  // One after the other: two checks at the same moment would send the same message twice.
  const run = (g.__cmsCheck ?? Promise.resolve()).then(() => checkNow(facts));
  g.__cmsCheck = run.catch(() => {});
  return run;
}

/** The email to the super admin. An email that cannot be made must not stop the other alerts. */
const mail = (...p: Parameters<typeof emailProblem>) =>
  emailProblem(...p).catch((e) => {
    console.error("Email about a problem could not be made", e);
    return false;
  });

async function checkNow(facts?: Facts) {
  const f = facts ?? (await collectFacts());
  const problems = findProblems(f);
  const open = { ...(await readOpen(f.dbOk)) };
  const before = JSON.stringify(open);
  const phone = await telegramReady();
  const now = Date.now();
  const name = await siteName();
  const where = process.env.APP_URL ? `\n${process.env.APP_URL}/watchdog` : "";
  let sent = 0;
  for (const p of problems) {
    const old = open[p.key];
    const o: OpenProblem = {
      fixed: p.fixed,
      open: true,
      told: !!old?.open && old.told,
      toldAt: old?.toldAt ?? 0,
      mailed: !!old?.open && !!old.mailed,
      mailedAt: old?.mailedAt ?? 0,
    };
    open[p.key] = o;
    if (p.backup) {
      const { ready, ...times } = hasWaited(old, now);
      Object.assign(o, times, { open: !!old?.open, bell: !!old?.open && !!old.bell });
      if (!ready) continue; // the backup box is most likely busy with it
      o.open = true;
    }
    if (f.dbOk && !o.bell) {
      const added = await addAlert({
        type: "health",
        level: "danger",
        permission: p.backup ? SUPER_ADMIN_ONLY : "watchdog.view",
        key: `outside:${p.key}`,
        // The backup has its own memory (bell): one alert until it works again.
        onceHours: p.backup ? 0 : REPEAT_HOURS,
        title: p.title,
        body: p.help,
        link: "/watchdog",
      });
      if (p.backup) o.bell = added;
    }
    // The phone message has its own memory, not the one of the bell. Before, a problem that came back after
    // "fixed now" was not told for 6 hours, and also not when Telegram could not be reached the first time.
    if (phone && now - o.toldAt >= (o.told ? REPEAT_HOURS * 36e5 : QUIET_MS)) {
      const r = await sendTelegram(`⚠️ ${name}: ${p.title}\n${p.help}${where}`);
      if (r.sent) {
        Object.assign(o, { told: true, toldAt: now });
        sent++;
      }
    }
    const mailWait = o.mailed ? EMAIL_REPEAT_HOURS * 36e5 : QUIET_MS;
    if (now - (o.mailedAt ?? 0) >= mailWait && (await mail(p, f.dbOk)))
      Object.assign(o, { mailed: true, mailedAt: now });
  }
  // When the database is down we cannot see SMS or errors, so we do not say they are fixed.
  const cannotSee = f.dbOk ? [] : ["sms", "errors"];
  for (const [key, o] of Object.entries(open)) {
    if (problems.some((x) => x.key === key) || cannotSee.includes(key)) continue;
    if (o.open && o.mailed && (await mail({ key, title: o.fixed, help: o.fixed, isFixed: true }, f.dbOk)))
      o.mailed = false; // told now, also when Telegram has to try again
    if (o.open && o.told && phone) {
      const r = await sendTelegram(`✅ ${name}: fixed now\n${o.fixed}`);
      if (!r.sent) continue; // Telegram did not take it: try again at the next check
      sent++;
    }
    if (now - Math.max(o.toldAt, o.mailedAt ?? 0) >= QUIET_MS) delete open[key];
    else open[key] = { fixed: o.fixed, open: false, told: false, toldAt: o.toldAt, mailedAt: o.mailedAt };
  }
  await saveOpen(f.dbOk, open, before);
  // Heartbeat: only when the app AND the database work. If it stops, the outside checker warns you.
  const hb = process.env.HEARTBEAT_URL;
  if (hb && f.dbOk)
    await fetch(hb, { signal: AbortSignal.timeout(10_000) }).catch(() => console.error("Heartbeat could not be sent"));
  return problems.length ? `${problems.map((p) => p.key).join(", ")}${sent ? `, ${sent} Telegram` : ""}` : "all good";
}

/** Owner presses "Send a test alert" on the Watchdog page. */
export async function sendTestAlert() {
  const name = await siteName();
  return sendTelegram(
    `✅ ${name}: this is a test. Alerts work. You will get a message here when the server, the database, SMS or the backup stops working.`,
  );
}
