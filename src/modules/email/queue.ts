// Emails wait in the database (EmailLog), and this file sends them. So an email is not lost when the internet is off,
// and the super admin sees in Settings > Email what was sent and what failed.
import { db } from "@/lib/db";
import { addAlert } from "@/lib/alerts";
import { inLines } from "@/lib/lines";
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";
import { isClosed } from "@/lib/updating";
import { emailReady, getEmailConfig } from "./config";
import { openMailer, type Mail, type MailProblem } from "./smtp";

/** Minutes to wait after the first, second, ... try that did not work. After the last one we stop. */
const WAIT = [1, 5, 15, 60, 180];
const TOO_OLD_HOURS = 24; // an email that waited this long says old things: do not send it any more
const STUCK_MINUTES = 5; // the app stopped in the middle of a send
const KEEP_DAYS = 60;
const AT_ONCE = 50;
/** The login does not work: wait this long before the next try. More tries would only make the email company angry. */
const LOGIN_WAIT = 15;

const g = globalThis as unknown as {
  __cmsEmailRun?: Promise<string> | null;
  __cmsEmailNext?: Promise<string> | null;
  __cmsEmailPause?: { until: number; account: string };
};

export type NewEmail = Mail & {
  kind: string;
  userId?: string;
  /** The same key is never sent two times, also when a job runs again or two run at the same moment. */
  key?: string;
};

/** Puts an email in the list and starts to send it. False = it was there already, or emails are off. */
export async function queueEmail(m: NewEmail): Promise<boolean> {
  if (!(await emailReady())) return false;
  if (m.key && (await db.emailLog.findUnique({ where: { key: m.key }, select: { id: true } }))) return false;
  const { files, ...rest } = m;
  try {
    await db.emailLog.create({
      data: {
        ...rest,
        files: { create: (files ?? []).map((f) => ({ ...f, data: Buffer.from(f.data) })) },
      },
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return false; // two at the same moment
    throw e;
  }
  sendSoon();
  return true;
}

/** Sends now, but nobody has to wait for it. The job does the same every minute. */
export function sendSoon() {
  setImmediate(() => void sendDue().catch((e) => console.error("Emails could not be sent", e)));
}

/**
 * The job: sends the emails that wait. Returns a short note for the Watchdog page.
 * One run at a time, so there are never many open lines to the email company. A call during a run gets the next run.
 */
export function sendDue(): Promise<string> {
  if (!g.__cmsEmailRun)
    return (g.__cmsEmailRun = sendNow().finally(() => {
      g.__cmsEmailRun = null;
    }));
  return (g.__cmsEmailNext ??= g.__cmsEmailRun
    .catch(() => "")
    .then(() => {
      g.__cmsEmailNext = null;
      return sendDue();
    }));
}

async function sendNow() {
  // During an update nothing is sent: if the old database comes back, the same email would go out a second time.
  if (await isClosed()) return "the system is being updated";
  const now = Date.now();
  if (!(await emailReady())) return "off";
  await db.emailLog.updateMany({
    where: { status: { in: ["WAITING", "SENDING"] }, createdAt: { lt: new Date(now - TOO_OLD_HOURS * 36e5) } },
    data: { status: "FAILED", error: "It waited more than 1 day, so it was too old to send." },
  });
  await db.emailLog.updateMany({
    where: { status: "SENDING", sendingAt: { lt: new Date(now - STUCK_MINUTES * 60_000) } },
    data: { status: "WAITING" },
  });
  const due = await db.emailLog.findMany({
    where: { status: "WAITING", nextTryAt: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
    take: AT_ONCE,
    select: { id: true },
  });
  if (!due.length) return "nothing to send";
  const c = await getEmailConfig();
  // A new password (or another account) is tried at once.
  const account = [c.host, c.port, c.user, c.password, c.from].join("\n");
  const pause = g.__cmsEmailPause;
  if (pause && pause.account === account && now < pause.until) return "the login does not work, waiting";
  const mailer = openMailer(c);
  let sent = 0;
  let failed = 0;
  let tell: MailProblem | null = null;
  let stop = false; // the login does not work
  try {
    await inLines(
      due,
      async ({ id }) => {
        if (stop) return;
        // Take it first, in one step: two runs at the same moment never send the same email.
        const took = await db.emailLog.updateMany({
          where: { id, status: "WAITING" },
          data: { status: "SENDING", sendingAt: new Date(), tries: { increment: 1 } },
        });
        if (!took.count) return;
        const m = await db.emailLog.findUniqueOrThrow({ where: { id }, include: { files: true } });
        const problem = await mailer.send(m);
        if (!problem) {
          await db.emailLog.update({
            where: { id },
            data: { status: "SENT", sentAt: new Date(), error: null, files: { deleteMany: {} } },
          });
          sent++;
          return;
        }
        failed++;
        const login = problem.what === "login";
        if (login) {
          stop = true;
          g.__cmsEmailPause = { until: now + LOGIN_WAIT * 60_000, account };
        }
        // A wrong login is not the fault of this email: it waits until the account is repaired (1 day at most).
        const wait = login ? 0 : problem.what === "address" ? undefined : WAIT[m.tries - 1];
        await db.emailLog.update({
          where: { id },
          data: {
            error: problem.text,
            ...(wait !== undefined
              ? { status: "WAITING", nextTryAt: new Date(Date.now() + wait * 60_000) }
              : { status: "FAILED" }),
          },
        });
        if (wait === undefined || login) tell = problem;
      },
      { lines: 2 },
    );
  } finally {
    mailer.close();
  }
  // One alert in the bell of the super admin. Without it, nobody sees that the emails stopped.
  const p = tell as MailProblem | null;
  if (p)
    await addAlert({
      type: "email_failed",
      level: "warn",
      permission: ONLY_SUPER_ADMIN,
      key: `email_failed:${p.what}`,
      onceHours: 24,
      title: "Emails could not be sent",
      body: p.text,
      link: "/settings?tab=email",
    });
  return `${sent} sent${failed ? `, ${failed} not sent` : ""}`;
}

/** The account works now (a good test): do not wait any longer. */
export function sendWaiting() {
  g.__cmsEmailPause = undefined;
  sendSoon();
}

/** Try a failed email again now. */
export async function sendAgain(id: string) {
  const r = await db.emailLog.updateMany({
    where: { id, status: "FAILED" },
    data: { status: "WAITING", tries: 0, nextTryAt: new Date(), createdAt: new Date() },
  });
  if (r.count) sendWaiting(); // a person asks for it: try at once
  return r.count > 0;
}

/** The job: old rows of the list go away. */
export async function cleanEmails() {
  const old = (days: number) => new Date(Date.now() - days * 864e5);
  const r = await db.emailLog.deleteMany({ where: { createdAt: { lt: old(KEEP_DAYS) } } });
  // Browsers that nobody used for more than a year.
  await db.knownDevice.deleteMany({ where: { lastAt: { lt: old(400) } } });
  return `${r.count} old emails removed`;
}
