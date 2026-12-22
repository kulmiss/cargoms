import { route } from "@/lib/api";
import { db } from "@/lib/db";

// Only the ids of the items on the way to my branch. Every page asks this every 30 seconds
// (for the "new items" sound), so it must stay very small and fast.
export const GET = route({ perm: "batches.view", feature: "incoming" }, async ({ user }) => {
  if (!user.branchId) return { ids: [] };
  const rows = await db.shipment.findMany({
    where: { destBranchId: user.branchId, status: { in: ["AT_AIRPORT", "FLYING", "ARRIVED"] } },
    select: { id: true },
  });
  return { ids: rows.map((r) => r.id) };
});
