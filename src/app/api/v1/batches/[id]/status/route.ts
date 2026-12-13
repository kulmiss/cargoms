import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { loadBatch } from "@/modules/batches/service";

const Schema = z.object({ to: z.enum(["AT_AIRPORT", "FLYING"]) });

// Sending branch moves the batch: at branch -> at airport -> flying.
// Arrival and "at pickup branch" happen by scanning at the other side.
export const POST = route({ perm: "batches.manage", feature: "batches" }, async ({ req, user, params }) => {
  const { to } = await body(req, Schema);
  const { batch, isOrigin } = await loadBatch(params.id, user);
  if (!isOrigin) fail(403, "Only the sending branch can do this.");
  const count = await db.shipment.count({ where: { batchId: batch.id, status: { not: "CANCELLED" } } });
  if (!count) fail(400, "This batch has no items.");
  const now = new Date();
  if (to === "AT_AIRPORT") {
    if (batch.status !== "AT_BRANCH") fail(400, "This batch is already at the airport.");
    if (!batch.flightNumber) fail(400, "Please type the flight number first.");
    await db.$transaction([
      db.batch.update({ where: { id: batch.id }, data: { status: "AT_AIRPORT", atAirportAt: now } }),
      db.shipment.updateMany({ where: { batchId: batch.id, status: "IN_BATCH" }, data: { status: "AT_AIRPORT" } }),
      db.box.updateMany({ where: { shipment: { batchId: batch.id }, airportOutAt: null }, data: { airportOutAt: now } }),
    ]);
  } else {
    if (batch.status !== "AT_AIRPORT") fail(400, "First mark the batch as given to the airline.");
    await db.$transaction([
      db.batch.update({ where: { id: batch.id }, data: { status: "FLYING", flyingAt: now } }),
      db.shipment.updateMany({ where: { batchId: batch.id, status: "AT_AIRPORT" }, data: { status: "FLYING" } }),
    ]);
  }
  await logActivity({ user, action: "batch.status", entity: "batch", entityId: batch.id, summary: `Batch ${batch.code}: ${to === "AT_AIRPORT" ? "given to the airline" : "flying"}`, before: { status: batch.status }, after: { status: to }, branchId: batch.branchId });
  return { ok: true };
});
