import { readFile } from "fs/promises";
import { join } from "path";

export type BackupState = "ok" | "old" | "failed" | "unknown";
/** The second copy (outside the server). "off" = not set up. */
export type CopyState = "ok" | "old" | "failed" | "off";

const hoursSince = (at: string | undefined, now: number) => {
  const t = at ? Date.parse(at) : NaN;
  return Number.isNaN(t) ? null : Math.round(((now - t) / 3_600_000) * 10) / 10;
};

/**
 * Reads last-backup.json (written by docker/backup.sh). "old" = no good copy for more than 30 hours.
 * copy = the second copy in another place (a folder or cloud storage), the same way.
 */
export async function backupStatus(
  dir = process.env.BACKUP_DIR,
  now = Date.now(),
): Promise<{
  state: BackupState;
  lastGoodAt: string | null;
  hoursAgo: number | null;
  copy: CopyState;
  copyHoursAgo: number | null;
  /** The files have a password (BACKUP_PASSWORD in .env). */
  locked: boolean;
  /** When the last try was, and the names of the files it made. */
  at: string | null;
  files: string[];
}> {
  const none = { locked: false, at: null, files: [] as string[] };
  if (!dir) return { state: "unknown", lastGoodAt: null, hoursAgo: null, copy: "off", copyHoursAgo: null, ...none };
  try {
    const s = JSON.parse(await readFile(join(dir, "last-backup.json"), "utf8")) as {
      ok?: boolean;
      lastGoodAt?: string;
      copy?: string;
      copyGoodAt?: string;
      locked?: boolean;
      at?: string;
      files?: string;
    };
    const hoursAgo = hoursSince(s.lastGoodAt, now);
    const copyHoursAgo = hoursSince(s.copyGoodAt, now);
    let copy: CopyState = "off";
    if (s.copy === "ok" || s.copy === "failed") {
      if (copyHoursAgo == null || copyHoursAgo > 30) copy = "old";
      else copy = s.copy;
    }
    const base = {
      lastGoodAt: s.lastGoodAt || null,
      hoursAgo,
      copy,
      copyHoursAgo,
      locked: s.locked === true,
      at: s.at || null,
      // Only plain file names (no folders), so a strange name can never point outside the backup folder.
      files: String(s.files ?? "")
        .split(" ")
        .filter((n) => /^[\w.-]+$/.test(n) && !n.startsWith(".")),
    };
    if (hoursAgo == null || hoursAgo > 30) return { state: "old", ...base };
    return { state: s.ok ? "ok" : "failed", ...base };
  } catch {
    // the folder is there, but no backup was ever written
    return { state: "old", lastGoodAt: null, hoursAgo: null, copy: "off", copyHoursAgo: null, ...none };
  }
}
