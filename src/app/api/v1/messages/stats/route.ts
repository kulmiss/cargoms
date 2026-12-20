import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { channelsReady } from "@/modules/messages/twilio";

// Message count and cost per month.
export const GET = route({ perm: "messages.view", feature: "messages" }, async ({ user }) => {
  const branch = user.allBranches ? null : (user.branchId ?? "__none__");
  const rows = await db.$queryRaw<
    { month: string; channel: string | null; status: string; n: bigint; cost: number | null }[]
  >`
    SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS month, channel, status, count(*) AS n, sum(cost)::float AS cost
    FROM "MessageLog"
    WHERE "createdAt" > now() - interval '12 months' AND kind <> 'RESET_CODE' AND (${branch}::text IS NULL OR "branchId" = ${branch})
    GROUP BY 1, 2, 3 ORDER BY 1 DESC`;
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
