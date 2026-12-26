import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { itemNames } from "@/modules/shipments/service";

// Items on the way to my branch.
export const GET = route({ perm: "batches.view", feature: "incoming" }, async ({ req, user }) => {
  const branchId = user.allBranches ? query(req).get("branchId") || user.branchId : user.branchId;
  if (!branchId) return { shipments: [], branchId: null };
  const shipments = await db.shipment.findMany({
    where: { destBranchId: branchId, status: { in: ["IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED"] } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      code: true,
      status: true,
      createdAt: true,
      originBranch: { select: { name: true, city: { select: { name: true, code: true } } } },
      receiverName: true,
      receiver: { select: { name: true } },
      batch: { select: { id: true, code: true, flightNumber: true, status: true, flyingAt: true, atAirportAt: true } },
      boxes: { select: { number: true, airportInAt: true, branchInAt: true, lostAt: true } },
    },
  });
  return { shipments: shipments.map(itemNames), branchId };
});
