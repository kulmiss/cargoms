import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { loadBatch, atAirportIfAllOut } from "@/modules/batches/service";
import { tellDriver, tellItemsLeft } from "@/modules/drivers/service";
import { many } from "@/lib/plural";

const Schema = z.object({ add: z.array(z.string()).default([]), remove: z.array(z.string()).default([]) });

// Add or take out items. Only while the batch is still at the branch.
export const POST = route({ perm: "batches.manage", feature: "batches" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const { batch, isOrigin } = await loadBatch(params.id, user);
  if (!isOrigin) fail(403, "Only the sending branch can change this batch.");
  if (batch.status !== "AT_BRANCH") fail(400, "This batch has left the branch. Items cannot be added or taken out.");
  const { added, removed, left, kept } = await db.$transaction(async (tx) => {
    // Lock the batch and check again: it may be given to the airline at this same moment. Without the lock,
    // an item added in that moment stayed "In batch" inside a batch that had already left (stuck for ever).
    const [now] = await tx.$queryRaw<
      { status: string }[]
    >`SELECT status FROM "Batch" WHERE id = ${batch.id} FOR UPDATE`;
    if (now?.status !== "AT_BRANCH") fail(400, "This batch has left the branch. Items cannot be added or taken out.");
    const added = await tx.shipment.updateMany({
      where: {
        id: { in: d.add },
        originBranchId: batch.branchId,
        toCityId: batch.toCityId,
        status: "SAVED",
        batchId: null,
      },
      data: { batchId: batch.id, status: "IN_BATCH" },
    });
    // Lock the items to take out: a box may be scanned out to the airline at this same moment.
    // The check below then sees that scan, and the item stays in the batch.
    if (d.remove.length)
      await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ANY(${d.remove}) ORDER BY id FOR UPDATE`;
    const removed = await tx.shipment.updateMany({
      where: {
        id: { in: d.remove },
        batchId: batch.id,
        status: "IN_BATCH",
        boxes: { none: { airportOutAt: { not: null } } },
      },
      data: { batchId: null, status: "SAVED" },
    });
    // A box that comes in a batch again starts its trip again: the old "taken by the driver" does not count.
    const left = await tx.shipment.findMany({
      where: { id: { in: d.remove }, batchId: null, status: "SAVED" },
      select: { id: true, code: true },
    });
    await tx.box.updateMany({
      where: { shipmentId: { in: left.map((s) => s.id) }, takenAt: { not: null } },
      data: { takenAt: null },
    });
    // Asked to leave, but still here. (An item that a coworker took out a moment ago does not count.)
    const kept = await tx.shipment.count({ where: { id: { in: d.remove }, batchId: batch.id } });
    return { added, removed, left: removed.count ? left.map((s) => s.code) : [], kept };
  });
  if (added.count || removed.count)
    await logActivity({
      user,
      action: "batch.items",
      entity: "batch",
      entityId: batch.id,
      summary: `Batch ${batch.code}: added ${added.count}, took out ${removed.count}`,
      after: d,
      branchId: batch.branchId,
    });
  if (added.count)
    await tellDriver(
      batch.driverOutId,
      "CHANGED",
      batch.code,
      `${many(added.count, "item")} added to this trip.`,
      user,
    );
  await tellItemsLeft(batch.id, left, user);
  // The items left may all be with the airline already: then the batch is "At airport" by itself.
  if (removed.count) await atAirportIfAllOut(batch.id, user);
  // Items with a box already given to the airline stay in the batch.
  return {
    added: added.count,
    removed: removed.count,
    ...(kept > 0
      ? {
          message: `${many(kept, "item")} ${kept === 1 ? "stays" : "stay"} in the batch: a box is already with the airline.`,
        }
      : {}),
  };
});
