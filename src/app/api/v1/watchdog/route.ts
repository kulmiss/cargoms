import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { alertWhere } from "@/lib/alerts";
import { peekStats } from "@/lib/health";
import { jobResults } from "@/modules/jobs";
import { channelsReady } from "@/modules/messages/twilio";
import { isOn } from "@/lib/features";
import { telegramReady } from "@/modules/outside-alerts/telegram";
import { backupStatus } from "@/lib/backup";

// Watchdog page: strange activity + system health.
export const GET = route({ perm: "watchdog.view", feature: "watchdog" }, async ({ user }) => {
  const since = new Date(Date.now() - 30 * 864e5);
  const t0 = Date.now();
  await db.$queryRaw`SELECT 1`;
  const dbMs = Date.now() - t0;
  const day = new Date(Date.now() - 864e5);
  const [alerts, checks, slow, failedMsgs, dbSize] = await Promise.all([
    db.alert.findMany({
      where: {
        AND: [
          alertWhere(user),
          { type: { in: ["watchdog", "money_diff", "money_open", "health", "late", "refund"] } },
          { createdAt: { gte: since } },
          ...(user.allBranches ? [{ NOT: { type: { in: ["late", "money_open"] }, branchId: { not: null } } }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.healthCheck.findMany({ where: { at: { gte: day } }, orderBy: { at: "asc" } }),
    db.requestStat.findMany({
      where: { at: { gte: new Date(Date.now() - 7 * 864e5) } },
      orderBy: { ms: "desc" },
      take: 20,
    }),
    (await isOn("messages"))
      ? db.messageLog.count({ where: { status: "FAILED", createdAt: { gte: day } } })
      : Promise.resolve(null),
    db.$queryRaw<{ size: string }[]>`SELECT pg_size_pretty(pg_database_size(current_database())) AS size`,
  ]);
  const live = peekStats();
  const mem = process.memoryUsage();
  const jobs = jobResults();
  const bk = await backupStatus();
  return {
    alerts,
    health: {
      dbMs,
      dbSize: dbSize[0]?.size ?? "-",
      uptimeHours: Math.round(process.uptime() / 360) / 10,
      memoryMb: Math.round(mem.rss / 1048576),
      requests: live.length,
      avgMs: live.length ? Math.round(live.reduce((a, s) => a + s.ms, 0) / live.length) : 0,
      errors: live.filter((s) => s.status >= 500).length,
      failedMessages: failedMsgs,
      messages: (await isOn("messages")) ? await channelsReady() : null,
      checks: checks.map((c) => ({ at: c.at, dbMs: c.dbMs, slow: c.slowCount, errors: c.errors })),
      slow: slow.map((s) => ({ id: String(s.id), at: s.at, path: s.path, ms: s.ms, status: s.status })),
      // null = no backup box here (a laptop with "npm run dev"). locked = the files have a password.
      backup: bk.state === "unknown" ? null : { state: bk.state, locked: bk.locked, copy: bk.copy },
      phoneAlerts: { telegram: await telegramReady(), heartbeat: !!process.env.HEARTBEAT_URL },
      jobs: Object.entries(jobs).map(([name, r]) => ({ name, at: new Date(r.at), out: r.out })),
    },
  };
});
