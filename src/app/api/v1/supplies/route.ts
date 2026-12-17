import { route, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";

// How many of each supply the branches have now.
// One branch: ?branchId=... (a one-branch worker always gets their own branch).
// No branchId and the person sees all branches: every branch, as a table.
export const GET = route({ perm: "supplies.view", feature: "supplies" }, async ({ req, user }) => {
  const q = query(req);
  const asked = q.get("branchId");
  const branchId = user.allBranches ? asked : user.branchId;
  if (!user.allBranches && !branchId) fail(400, "You have no branch. Ask the owner to give you one.");
  if (branchId && !canSeeBranch(user, branchId)) fail(404, "Branch not found.");
  const items = await db.supplyItem.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, unit: true, lowAt: true } });
  const branches = await db.branch.findMany({
    where: branchId ? { id: branchId } : { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, city: { select: { name: true } } },
  });
  if (branchId && !branches.length) fail(404, "Branch not found.");
  const stocks = await db.supplyStock.findMany({ where: { branchId: { in: branches.map((b) => b.id) }, itemId: { in: items.map((i) => i.id) } }, select: { itemId: true, branchId: true, count: true } });
  const counts: Record<string, Record<string, number>> = {};
  for (const s of stocks) (counts[s.branchId] ??= {})[s.itemId] = s.count;
  const [waitingSends, waitingAsks] = await Promise.all([
    db.supplySend.count({ where: { status: "ON_THE_WAY", ...(branchId ? { branchId } : {}) } }),
    db.supplyAsk.count({ where: { status: "WAITING", ...(branchId ? { branchId } : {}) } }),
  ]);
  return {
    items,
    branches: branches.map((b) => ({ id: b.id, name: b.name, cityName: b.city.name, counts: Object.fromEntries(items.map((i) => [i.id, counts[b.id]?.[i.id] ?? 0])) })),
    waitingSends,
    waitingAsks,
  };
});
