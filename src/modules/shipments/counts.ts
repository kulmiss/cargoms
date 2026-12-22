import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

// Fast counts for lists.
// Prisma's "_count" in a list counts the WHOLE table first (all boxes, all shipments) and then joins.
// With 100,000 items this made lists slow. Here we count only for the rows on the screen, using an index.

/** Number of boxes of each shipment. */
export async function boxCounts(shipmentIds: string[]): Promise<Record<string, number>> {
  if (!shipmentIds.length) return {};
  const rows = await db.box.groupBy({
    by: ["shipmentId"],
    where: { shipmentId: { in: shipmentIds } },
    _count: { _all: true },
  });
  return Object.fromEntries(rows.map((r) => [r.shipmentId, r._count._all]));
}

/** Number of shipments in each batch. */
export async function batchShipmentCounts(batchIds: string[]): Promise<Record<string, number>> {
  if (!batchIds.length) return {};
  const rows = await db.shipment.groupBy({
    by: ["batchId"],
    where: { batchId: { in: batchIds } },
    _count: { _all: true },
  });
  return Object.fromEntries(rows.map((r) => [r.batchId!, r._count._all]));
}

/** Number of items each customer sent and got. Give `scope` to count only the items this person may see (their branch). */
export async function customerShipmentCounts(customerIds: string[], scope: Prisma.ShipmentWhereInput = {}) {
  if (!customerIds.length) return {} as Record<string, { sent: number; received: number }>;
  const [sent, received] = await Promise.all([
    db.shipment.groupBy({
      by: ["senderId"],
      where: { AND: [{ senderId: { in: customerIds }, returnOfId: null }, scope] }, // a trip back is not a new item
      _count: { _all: true },
    }),
    db.shipment.groupBy({
      by: ["receiverId"],
      where: { AND: [{ receiverId: { in: customerIds }, returnOfId: null }, scope] },
      _count: { _all: true },
    }),
  ]);
  const out: Record<string, { sent: number; received: number }> = Object.fromEntries(
    customerIds.map((id) => [id, { sent: 0, received: 0 }]),
  );
  for (const r of sent) out[r.senderId].sent = r._count._all;
  for (const r of received) out[r.receiverId].received = r._count._all;
  return out;
}
