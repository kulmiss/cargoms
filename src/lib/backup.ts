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
}> {
  if (!dir) return { state: "unknown", lastGoodAt: null, hoursAgo: null, copy: "off", copyHoursAgo: null };
  try {
    const s = JSON.parse(await readFile(join(dir, "last-backup.json"), "utf8")) as {
      ok?: boolean;
      lastGoodAt?: string;
      copy?: string;
      copyGoodAt?: string;
    };
    const hoursAgo = hoursSince(s.lastGoodAt, now);
    const copyHoursAgo = hoursSince(s.copyGoodAt, now);
    let copy: CopyState = "off";
    if (s.copy === "ok" || s.copy === "failed") {
      if (copyHoursAgo == null || copyHoursAgo > 30) copy = "old";
      else copy = s.copy;
    }
    const base = { lastGoodAt: s.lastGoodAt || null, hoursAgo, copy, copyHoursAgo };
    if (hoursAgo == null || hoursAgo > 30) return { state: "old", ...base };
    return { state: s.ok ? "ok" : "failed", ...base };
  } catch {
    // the folder is there, but no backup was ever written
    return { state: "old", lastGoodAt: null, hoursAgo: null, copy: "off", copyHoursAgo: null };
  }
}
