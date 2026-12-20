import type { Prisma } from "@prisma/client";
import { route, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";

// The history: every change of a count (newest first, 500 max).
export const GET = route({ perm: "supplies.view", feature: "supplies" }, async ({ req, user }) => {
  const q = query(req);
  const where: Prisma.SupplyMoveWhereInput = {};
  const branchId = user.allBranches ? q.get("branchId") : user.branchId;
  if (!user.allBranches && !branchId) fail(400, "You have no branch.");
  if (branchId) {
    if (!canSeeBranch(user, branchId)) fail(404, "Branch not found.");
    where.branchId = branchId;
  }
  const itemId = q.get("itemId");
  if (itemId) where.itemId = itemId;
  const rows = await db.supplyMove.findMany({
    where,
    orderBy: [{ at: "desc" }, { id: "asc" }],
    take: 500,
    include: { item: { select: { name: true, unit: true } } },
  });
  const branches = Object.fromEntries(
    (
      await db.branch.findMany({
        where: { id: { in: [...new Set(rows.map((r) => r.branchId))] } },
        select: { id: true, name: true },
      })
    ).map((b) => [b.id, b.name]),
  );
  const codes = Object.fromEntries(
    (
      await db.shipment.findMany({
        where: { id: { in: rows.flatMap((r) => (r.shipmentId ? [r.shipmentId] : [])) } },
        select: { id: true, code: true },
      })
    ).map((s) => [s.id, s.code]),
  );
  return {
    moves: rows.map((r) => ({
      ...r,
      branchName: branches[r.branchId] ?? "",
      shipmentCode: r.shipmentId ? (codes[r.shipmentId] ?? null) : null,
    })),
  };
});
