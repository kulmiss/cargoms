// What counts as a problem for the phone alerts. No database here, so it is easy to test.
import type { BackupState } from "@/lib/backup";

export type Facts = {
  dbOk: boolean;
  /** Messages in the last 30 minutes (null = messages are off or Twilio is not set up). */
  messages: { sent: number; failed: number; stuck: number } | null;
  backup: BackupState;
  backupHoursAgo: number | null;
  /** Free disk space where photos are kept. */
  disk: { freeGb: number; freePct: number } | null;
  /** Server errors (5xx) in the last health check. */
  errors: number;
};

export type Problem = { key: string; title: string; help: string; fixed: string };

/** Decides what is wrong. Pure (no database), so it is easy to test. */
export function findProblems(f: Facts): Problem[] {
  const out: Problem[] = [];
  if (!f.dbOk)
    out.push({
      key: "db",
      fixed: "The database answers again.",
      title: "The database is not answering",
      help: "Workers cannot save or find items. Please tell your IT person now.",
    });
  const m = f.messages;
  if (m && m.failed >= 3 && m.sent === 0)
    out.push({
      key: "sms",
      fixed: "SMS and WhatsApp work again.",
      title: "SMS and WhatsApp are not working",
      help: `${m.failed} messages failed in the last 30 minutes and none were sent. Check your Twilio account (money left, account on).`,
    });
  else if (m && m.stuck >= 3)
    out.push({
      key: "sms",
      fixed: "SMS and WhatsApp work again.",
      title: "SMS and WhatsApp are not working",
      help: `${m.stuck} messages are waiting for more than 10 minutes. Check the internet on the server and your Twilio account.`,
    });
  if (f.backup === "failed" || f.backup === "old")
    out.push({
      key: "backup",
      fixed: "The daily backup works again.",
      title: "The daily backup is not working",
      help:
        f.backupHoursAgo != null
          ? `The last good backup was ${f.backupHoursAgo} hours ago.`
          : "No good backup was found.",
    });
  if (f.disk && (f.disk.freePct < 10 || f.disk.freeGb < 2))
    out.push({
      key: "disk",
      fixed: "The server disk has enough free space again.",
      title: "The server disk is almost full",
      help: `Only ${f.disk.freeGb} GB (${f.disk.freePct}%) is free. When it is full, the system stops saving.`,
    });
  if (f.errors >= 5)
    out.push({
      key: "errors",
      fixed: "The errors have stopped.",
      title: "Many errors in the system",
      help: `${f.errors} errors in the last 5 minutes. Workers may see "Something went wrong".`,
    });
  return out;
}
