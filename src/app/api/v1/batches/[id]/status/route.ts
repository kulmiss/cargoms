import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { loadBatch, markAtAirport } from "@/modules/batches/service";

const Schema = z.object({ to: z.enum(["AT_AIRPORT"]) });

// Sending branch marks the batch as given to the airline (when no driver scanned it).
// Arrival and "at pickup branch" happen by scanning at the other side.
export const POST = route({ perm: "batches.manage", feature: "batches" }, async ({ req, user, params }) => {
  const { to } = await body(req, Schema);
  const { batch, isOrigin } = await loadBatch(params.id, user);
  if (!isOrigin) fail(403, "Only the sending branch can do this.");
  const count = await db.shipment.count({ where: { batchId: batch.id, status: { not: "CANCELLED" } } });
  if (!count) fail(400, "This batch has no items.");
  const now = new Date();
  if (batch.status !== "AT_BRANCH") fail(400, "This batch is already at the airport.");
  if (!batch.flightNumber) fail(400, "Please type the flight number first.");
  if (!(await markAtAirport(batch.id, now))) fail(400, "This batch is already at the airport.");
  await logActivity({
    user,
    action: "batch.status",
    entity: "batch",
    entityId: batch.id,
    summary: `Batch ${batch.code}: given to the airline`,
    before: { status: batch.status },
    after: { status: to },
    branchId: batch.branchId,
  });
  return { ok: true };
});
