import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { resolveBranch } from "@/modules/money-check/service";
import { notConfirmed } from "@/modules/money-check/open-days";

export const GET = route(
  { perm: ["moneycheck.do", "moneycheck.view"], feature: "money_check" },
  async ({ req, user }) => {
    const q = query(req);
    const branchId =
      user.allBranches && !q.get("branchId") ? undefined : (await resolveBranch(user, q.get("branchId"))).id;
    const [checks, open] = await Promise.all([
      db.moneyCheck.findMany({ where: { branchId }, orderBy: { dayKey: "desc" }, take: 60 }),
      notConfirmed(branchId),
    ]);
    const branches = await db.branch.findMany({
      where: { id: { in: [...new Set(checks.map((c) => c.branchId))] } },
      select: { id: true, name: true },
    });
    const n = Object.fromEntries(branches.map((b) => [b.id, b.name]));
    return {
      open, // days with money that nobody confirmed
      checks: checks.map((c) => ({
        id: c.id,
        branchId: c.branchId,
        branchName: n[c.branchId],
        dayKey: c.dayKey,
        status: c.status,
        hasDiff: c.hasDiff,
        confirmedBy: c.confirmedBy,
        confirmedAt: c.confirmedAt,
        totals: c.totals,
      })),
    };
  },
);
