import { readFile } from "fs/promises";
import { join } from "path";

export type BackupState = "ok" | "old" | "failed" | "unknown";

/** Reads last-backup.json (written by docker/backup.sh). "old" = no good copy for more than 30 hours. */
export async function backupStatus(
  dir = process.env.BACKUP_DIR,
  now = Date.now(),
): Promise<{ state: BackupState; lastGoodAt: string | null; hoursAgo: number | null }> {
  if (!dir) return { state: "unknown", lastGoodAt: null, hoursAgo: null };
  try {
    const s = JSON.parse(await readFile(join(dir, "last-backup.json"), "utf8")) as {
      ok?: boolean;
      lastGoodAt?: string;
    };
    const good = s.lastGoodAt ? Date.parse(s.lastGoodAt) : NaN;
    const hoursAgo = Number.isNaN(good) ? null : Math.round(((now - good) / 3_600_000) * 10) / 10;
    if (hoursAgo == null || hoursAgo > 30) return { state: "old", lastGoodAt: s.lastGoodAt || null, hoursAgo };
    return { state: s.ok ? "ok" : "failed", lastGoodAt: s.lastGoodAt!, hoursAgo };
  } catch {
    return { state: "old", lastGoodAt: null, hoursAgo: null }; // the folder is there, but no backup was ever written
  }
}
