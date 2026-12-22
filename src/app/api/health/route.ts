import { db } from "@/lib/db";
import { backupStatus } from "@/lib/backup";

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
    return Response.json(
      { ok: true, dbMs, backup: bk.state, backupCopy: bk.copy },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false, error: "Database is not reachable." }, { status: 503 });
  }
}
