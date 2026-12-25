// Outside alerts: tells the owner on Telegram when something important stops working,
// and again when it works again. Runs every 2 minutes (src/modules/jobs-extra.ts).
// It also sends a "heartbeat" (a small "I am alive" call) to an outside checker, like
// healthchecks.io. If the heartbeat stops (server off, no internet, app or database down),
// the outside checker sends the Telegram alert. See docs/ALERTS.md.
import { statfs } from "fs/promises";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { addAlert } from "@/lib/alerts";
import { backupStatus } from "@/lib/backup";
import { getSettings, companyName } from "@/lib/settings";
import { twilioReady } from "@/modules/messages/twilio";
import { sendTelegram, telegramReady } from "./telegram";
import { getTelegramConfig } from "./telegram-config";
import { findProblems, type Facts, type Problem } from "./problems";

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

const g = globalThis as unknown as { __cmsProblems?: Map<string, Problem> };
const REPEAT_HOURS = 6; // a problem that stays is sent again every 6 hours

async function siteName() {
  try {
    return companyName((await getSettings()).branding.name);
  } catch {
    return companyName();
  }
}

/** The job. Returns a short note for the Watchdog page. */
export async function outsideCheck(facts?: Facts) {
  const f = facts ?? (await collectFacts());
  const problems = findProblems(f);
  const open = (g.__cmsProblems ??= new Map());
  const name = await siteName();
  const where = process.env.APP_URL ? `\n${process.env.APP_URL}/watchdog` : "";
  let sent = 0;
  for (const p of problems) {
    // The bell alert also stops repeats (it is saved, so it works after a restart too).
    // When the database is down the bell cannot be saved, so we use the memory only.
    const isNew = f.dbOk
      ? await addAlert({
          type: "health",
          level: "danger",
          permission: "watchdog.view",
          key: `outside:${p.key}`,
          onceHours: REPEAT_HOURS,
          title: p.title,
          body: p.help,
          link: "/watchdog",
        })
      : !open.has(p.key);
    open.set(p.key, p);
    if (isNew && (await telegramReady())) {
      await sendTelegram(`⚠️ ${name}: ${p.title}\n${p.help}${where}`);
      sent++;
    }
  }
  // When the database is down we cannot see SMS or errors, so we do not say they are fixed.
  const cannotSee = f.dbOk ? [] : ["sms", "errors"];
  for (const [key, p] of open) {
    if (problems.some((x) => x.key === key) || cannotSee.includes(key)) continue;
    open.delete(key);
    if (await telegramReady()) {
      await sendTelegram(`✅ ${name}: fixed now\n${p.fixed}`);
      sent++;
    }
  }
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
