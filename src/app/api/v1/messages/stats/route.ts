import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { channelsReady } from "@/modules/messages/twilio";

type Row = { month: string; channel: string | null; status: string; n: bigint; cost: number | null };

// Speed: the months before this month almost never change, so they are kept in memory for 10 minutes
// (one copy for each branch). Only this month is counted every time. Before, all 12 months were counted
// on every visit (about 0.15 seconds with 370,000 messages, and slower as messages grow).
const OLD_MONTHS_MS = 10 * 60_000;
const store = globalThis as unknown as { __cmsMsgStats?: Map<string, { at: number; month: string; rows: Row[] }> };

async function oldMonths(branch: string | null, thisMonth: string): Promise<Row[]> {
  const cache = (store.__cmsMsgStats ??= new Map());
  const key = branch ?? "*";
  const hit = cache.get(key);
  if (hit && hit.month === thisMonth && Date.now() - hit.at < OLD_MONTHS_MS) return hit.rows;
  const rows = await db.$queryRaw<Row[]>`
    SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS month, channel, status, count(*) AS n, sum(cost)::float AS cost
    FROM "MessageLog"
    WHERE "createdAt" > now() - interval '12 months' AND "createdAt" < date_trunc('month', now())
      AND kind <> 'RESET_CODE' AND (${branch}::text IS NULL OR "branchId" = ${branch})
    GROUP BY 1, 2, 3`;
  cache.set(key, { at: Date.now(), month: thisMonth, rows });
  return rows;
}

// Message count and cost per month.
export const GET = route({ perm: "messages.view", feature: "messages" }, async ({ user }) => {
  const branch = user.allBranches ? null : (user.branchId ?? "__none__");
  const [now, [{ m: thisMonth }]] = await Promise.all([
    db.$queryRaw<Row[]>`
    SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS month, channel, status, count(*) AS n, sum(cost)::float AS cost
    FROM "MessageLog"
    WHERE "createdAt" >= date_trunc('month', now()) AND "createdAt" > now() - interval '12 months'
      AND kind <> 'RESET_CODE' AND (${branch}::text IS NULL OR "branchId" = ${branch})
    GROUP BY 1, 2, 3`,
    db.$queryRaw<{ m: string }[]>`SELECT to_char(now(), 'YYYY-MM') AS m`,
  ]);
  const rows = [...now, ...(await oldMonths(branch, thisMonth))].sort((a, b) => b.month.localeCompare(a.month));
  const months = new Map<
    string,
    { month: string; whatsapp: number; sms: number; failed: number; off: number; waiting: number; cost: number }
  >();
  for (const r of rows) {
    const m = months.get(r.month) ?? { month: r.month, whatsapp: 0, sms: 0, failed: 0, off: 0, waiting: 0, cost: 0 };
    const n = Number(r.n);
    if (r.status === "SENT") r.channel === "SMS" ? (m.sms += n) : (m.whatsapp += n);
    else if (r.status === "FAILED") m.failed += n;
    else if (r.status === "OFF") m.off += n;
    else m.waiting += n;
    m.cost += r.cost ?? 0;
    months.set(r.month, m);
  }
  return {
    months: [...months.values()].map((m) => ({ ...m, cost: Math.round(m.cost * 100) / 100 })),
    ready: await channelsReady(),
  };
});
