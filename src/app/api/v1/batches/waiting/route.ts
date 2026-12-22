import { route } from "@/lib/api";
import { db } from "@/lib/db";

// Saved items that are not in a flight batch yet, counted for each city they go to.
// The Flight batches page shows them, with one button to make the batch.
export const GET = route({ perm: "batches.manage", feature: "batches" }, async ({ user }) => {
  const rows = await db.shipment.groupBy({
    by: ["originBranchId", "toCityId"],
    where: {
      status: "SAVED",
      batchId: null,
      ...(user.allBranches ? {} : { originBranchId: user.branchId ?? "__none__" }),
    },
    _count: true,
    _min: { createdAt: true },
  });
  const [branches, cities] = await Promise.all([
    db.branch.findMany({
      where: { id: { in: rows.map((r) => r.originBranchId) } },
      select: { id: true, name: true },
    }),
    db.city.findMany({ where: { id: { in: rows.map((r) => r.toCityId) } }, select: { id: true, name: true } }),
  ]);
  const name = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? "-";
  return {
    waiting: rows
      .map((r) => ({
        branchId: r.originBranchId,
        branchName: name(branches, r.originBranchId),
        toCityId: r.toCityId,
        cityName: name(cities, r.toCityId),
        count: r._count,
        oldest: r._min.createdAt,
      }))
      .sort((a, b) => b.count - a.count || a.cityName.localeCompare(b.cityName)),
  };
});
