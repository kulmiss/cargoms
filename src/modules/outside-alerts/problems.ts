// What counts as a problem for the phone alerts. No database here, so it is easy to test.
import type { BackupState, CopyState } from "@/lib/backup";

export type Facts = {
  dbOk: boolean;
  /** Messages in the last 30 minutes (null = messages are off or Twilio is not set up). */
  messages: { sent: number; failed: number; stuck: number } | null;
  backup: BackupState;
  backupHoursAgo: number | null;
  /** The second backup copy (outside the server). Missing or "off" = not set up, no alert. */
  backupCopy?: CopyState;
  backupCopyHoursAgo?: number | null;
  /** Free disk space where photos are kept. */
  disk: { freeGb: number; freePct: number } | null;
  /** Server errors (5xx) in the last health check. */
  errors: number;
};

export type Problem = {
  key: string;
  title: string;
  help: string;
  fixed: string;
  /** About the backup: only the super admin sees it, one time in the bell, and not at once (see hasWaited). */
  backup?: true;
};

/** A backup problem must be there this long before anybody hears it. */
export const BACKUP_WAIT_MS = 30 * 60_000;
/** The check runs every 2 minutes. No check for longer than this = the computer was off or asleep. */
const ASLEEP_MS = 10 * 60_000;

/**
 * When a computer wakes up, its last backup is often old. The backup box makes a new one in the first minutes, so an
 * alert at once would be wrong. This counts how long the problem is there while the computer is on.
 * After a sleep it counts from the start.
 */
export function hasWaited(old: { since?: number; seen?: number } | undefined, now: number) {
  const gap = now - (old?.seen ?? 0);
  const since = old?.since != null && gap >= 0 && gap <= ASLEEP_MS ? old.since : now;
  return { since, seen: now, ready: now - since >= BACKUP_WAIT_MS };
}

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
      backup: true,
      fixed: "The daily backup works again.",
      title: "The daily backup is not working",
      help:
        f.backupHoursAgo != null
          ? `The last good backup was ${f.backupHoursAgo} hours ago.`
          : "No good backup was found.",
    });
  if (f.backupCopy === "failed" || f.backupCopy === "old")
    out.push({
      key: "backup-copy",
      backup: true,
      fixed: "The second backup copy works again.",
      title: "The second backup copy is not working",
      help:
        f.backupCopyHoursAgo != null
          ? `The backup was not sent to the second place. The last good copy there was ${f.backupCopyHoursAgo} hours ago.`
          : "The backup was never sent to the second place. Check the BACKUP_ values in .env.",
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
