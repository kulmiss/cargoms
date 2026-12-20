import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { loadBatch } from "@/modules/batches/service";

const Schema = z.object({ add: z.array(z.string()).default([]), remove: z.array(z.string()).default([]) });

// Add or take out items. Only while the batch is still at the branch.
export const POST = route({ perm: "batches.manage", feature: "batches" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const { batch, isOrigin } = await loadBatch(params.id, user);
  if (!isOrigin) fail(403, "Only the sending branch can change this batch.");
  if (batch.status !== "AT_BRANCH") fail(400, "This batch has left the branch. Items cannot be added or taken out.");
  const added = await db.shipment.updateMany({
    where: {
      id: { in: d.add },
      originBranchId: batch.branchId,
      toCityId: batch.toCityId,
      status: "SAVED",
      batchId: null,
    },
    data: { batchId: batch.id, status: "IN_BATCH" },
  });
  const removed = await db.shipment.updateMany({
    where: {
      id: { in: d.remove },
      batchId: batch.id,
      status: "IN_BATCH",
      boxes: { none: { airportOutAt: { not: null } } },
    },
    data: { batchId: null, status: "SAVED" },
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
  // Items with a box already given to the airline stay in the batch.
  const kept = d.remove.length - removed.count;
  return {
    added: added.count,
    removed: removed.count,
    ...(kept > 0 ? { message: `${kept} item(s) stay in the batch: a box is already with the airline.` } : {}),
  };
});
