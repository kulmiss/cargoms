// After each good daily backup: one Telegram message ("the backup worked"), and the database file itself.
// The file is sent ONLY when it is locked with a password (BACKUP_PASSWORD), because it holds customer names
// and phone numbers. It goes to one person only (see backupChat). On or off: Settings > Rules.
// A backup that did NOT work is not handled here: the phone alerts tell the owner (check.ts).
import { stat } from "fs/promises";
import { join } from "path";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { backupStatus } from "@/lib/backup";
import { getSettings } from "@/lib/settings";
import { SUMMARY_TZ } from "./daily-summary";
import { backupChat, sendTelegram, sendTelegramFile, telegramReady, TELEGRAM_FILE_LIMIT } from "./telegram";

const KEY = "_backupReport"; // a row in the Setting table (not shown in Settings): what we sent for which backup
const MAX_TRIES = 12; // the job runs every 10 minutes, so it tries for about 2 hours when Telegram cannot be reached
// busyUntil: one run is sending right now. Another run that starts in this time does nothing, so nothing is sent
// two times. It is longer than the longest send (a big file on a slow line). After a crash, the next try waits for it.
type State = { at: string; message: boolean; file: boolean; tries: number; busyUntil?: number };
const BUSY_MS = 15 * 60_000;

const mb = (bytes: number) => (bytes < 1024 * 1024 ? "less than 1 MB" : `${Math.round(bytes / 1024 / 1024)} MB`);
const size = async (path: string) => (await stat(path).catch(() => null))?.size ?? 0;

/** The database files of the real system (not the demo website: its database name ends with "_demo"). */
export const realDumps = (files: string[]) => files.filter((n) => /\.dump(\.gpg)?$/.test(n) && !/_demo_\d/.test(n));

export function reportText(p: {
  name: string;
  at: string;
  dbBytes: number;
  photoBytes: number;
  locked: boolean;
  copy: string;
  fileNote: string;
}) {
  const when = new Intl.DateTimeFormat("en-GB", {
    timeZone: SUMMARY_TZ,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(p.at));
  return [
    `✅ ${p.name}: the daily backup worked`,
    `When: ${when} (Ethiopia time)`,
    `Size: database ${mb(p.dbBytes)}, photos ${mb(p.photoBytes)}`,
    p.locked ? "Locked with a password: yes" : "Locked with a password: NO. Anyone who gets the files can read them.",
    p.copy === "ok"
      ? "Second copy in another place: yes"
      : p.copy === "off"
        ? "Second copy in another place: not set up"
        : "Second copy in another place: NOT working",
    ...(p.fileNote ? [p.fileNote] : []),
  ].join("\n");
}

/** The job. Returns a short note for the Watchdog page. */
export async function backupReport(dir = process.env.BACKUP_DIR, now = Date.now()) {
  const s = await getSettings();
  const want = s.backupOnTelegram;
  if (!want.message && !want.file) return "off";
  if (!(await telegramReady())) return "Telegram is not set up";
  if (!dir) return "no backup folder";
  const bk = await backupStatus(dir, now);
  if (!bk.at || bk.state !== "ok") return "no new good backup";
  if (now - Date.parse(bk.at) > 24 * 36e5) return "the last backup is old";

  const row = await db.setting.findUnique({ where: { key: KEY } });
  const old = row?.value as State | undefined;
  const st: State = old?.at === bk.at ? { ...old } : { at: bk.at, message: false, file: false, tries: 0 };
  if (st.message && st.file) return "already sent";
  if ((st.busyUntil ?? 0) > Date.now()) return "another run is sending it";
  if (st.tries >= MAX_TRIES) return "gave up (Telegram could not be reached)";
  // Take this try first, in one step, so two runs at the same moment never send the same thing two times.
  st.tries++;
  st.busyUntil = Date.now() + BUSY_MS;
  const next = JSON.stringify(st);
  const took = row
    ? await db.$executeRaw`UPDATE "Setting" SET value = ${next}::jsonb, "updatedAt" = now()
        WHERE key = ${KEY} AND value = ${JSON.stringify(row.value)}::jsonb`
    : await db.$executeRaw`INSERT INTO "Setting" (key, value, "updatedAt") VALUES (${KEY}, ${next}::jsonb, now())
        ON CONFLICT (key) DO NOTHING`;
  if (!took) return "another run is sending it";

  const dumps = realDumps(bk.files);
  let dbBytes = 0;
  for (const n of dumps) dbBytes += await size(join(dir, n));
  let photoBytes = 0;
  for (const n of bk.files.filter((x) => x.startsWith("photos-"))) photoBytes += await size(join(dir, n));

  // What happens with the file? Decide first, so the message can say it.
  let fileNote = "";
  let sendFiles: string[] = [];
  if (!want.file) st.file = true;
  else if (!bk.locked) {
    st.file = true;
    fileNote = "The file is NOT sent here, because it has no password. Set BACKUP_PASSWORD in the .env file.";
  } else if (!(await backupChat())) {
    st.file = true;
    fileNote = "The file is NOT sent, because only a group gets the messages. Pick one person in Settings > Telegram.";
  } else if (!dumps.length) st.file = true;
  else {
    for (const n of dumps) {
      if ((await size(join(dir, n))) > TELEGRAM_FILE_LIMIT) {
        fileNote = `The database file is too big for Telegram (${mb(await size(join(dir, n)))}, the limit is 50 MB). It is safe in the backups folder${bk.copy === "ok" ? " and in the second place" : ""}.`;
      } else sendFiles.push(n);
    }
    if (!sendFiles.length) st.file = true;
    else if (!fileNote) fileNote = "The locked database file comes in the next message. Photos are not sent (too big).";
  }
  if (st.file) sendFiles = [];

  const out: string[] = [];
  if (!st.message) {
    if (!want.message) st.message = true;
    else {
      const r = await sendTelegram(
        reportText({
          name: s.branding.name,
          at: bk.at,
          dbBytes,
          photoBytes,
          locked: bk.locked,
          copy: bk.copy,
          fileNote,
        }),
      );
      // One of the chats got it: done. With "try again", the good chats got the same message every 10 minutes.
      st.message = r.sent > 0;
      out.push(r.ok ? "message sent" : `message not sent${r.sent ? " to everyone" : ""}: ${r.error}`);
    }
  }
  if (sendFiles.length) {
    let ok = true;
    for (const n of sendFiles) {
      const r = await sendTelegramFile(
        join(dir, n),
        n,
        `🔒 ${s.branding.name}: database backup. This file is locked. It opens only with your backup password. Do not forward it.`,
      );
      if (!r.ok) {
        ok = false;
        out.push(`file not sent: ${r.error}`);
      }
    }
    st.file = ok;
    if (ok) out.push("file sent");
  }
  delete st.busyUntil;
  await db.setting.update({ where: { key: KEY }, data: { value: st as unknown as Prisma.InputJsonValue } });
  return out.join(", ") || "nothing to send";
}
