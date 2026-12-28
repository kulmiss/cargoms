import { db } from "@/lib/db";
import { backupStatus } from "@/lib/backup";
import { isClosed } from "@/lib/updating";

// Simple check for hosting services and uptime monitors. No login needed. Shows no private data.
export const dynamic = "force-dynamic";
export async function GET() {
  const t0 = Date.now();
  try {
    await db.$queryRaw`SELECT 1`;
    const dbMs = Date.now() - t0;
    // backup: ok, failed (last try), old (no good copy for 30 hours) or unknown (no backup folder, like on a laptop).
    // backupCopy: the second copy in another place: ok, failed, old or off (not set up).
    const bk = await backupStatus();
    // updating: only there while the system is closed for an update.
    const updating = (await isClosed()) ? { updating: true } : {};
    return Response.json(
      { ok: true, dbMs, backup: bk.state, backupCopy: bk.copy, ...updating },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false, error: "Database is not reachable." }, { status: 503 });
  }
}
