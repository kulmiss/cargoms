import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { loadBatch, markAtAirport } from "@/modules/batches/service";

const Schema = z.object({
  to: z.enum(["AT_AIRPORT"]),
  // When the batch has no flight number yet, it can come together with this step.
  flightNumber: z.string().trim().max(20, "The flight number is too long.").optional(),
});

// Sending branch marks the batch as given to the airline (when no driver scanned it).
// Arrival and "at pickup branch" happen by scanning at the other side.
export const POST = route({ perm: "batches.manage", feature: "batches" }, async ({ req, user, params }) => {
  const { to, flightNumber } = await body(req, Schema);
  const { batch, isOrigin } = await loadBatch(params.id, user);
  if (!isOrigin) fail(403, "Only the sending branch can do this.");
  const count = await db.shipment.count({ where: { batchId: batch.id, status: { not: "CANCELLED" } } });
  if (!count) fail(400, "This batch has no items.");
  const now = new Date();
  if (batch.status !== "AT_BRANCH") fail(400, "This batch is already at the airport.");
  const typed = flightNumber?.toUpperCase() ?? "";
  if (!batch.flightNumber && !typed) fail(400, "Please type the flight number first.", "flightNumber");
  // A coworker typed a number while the window was open: never write over it.
  if (batch.flightNumber && typed && typed !== batch.flightNumber)
    fail(409, `A coworker already typed the flight number: ${batch.flightNumber}. Please check it, then try again.`);
  const newFlight = batch.flightNumber ? undefined : typed;
  if (!(await markAtAirport(batch.id, now, newFlight)))
    fail(409, "This batch was just changed by someone else. Please look at it again.");
  await logActivity({
    user,
    action: "batch.status",
    entity: "batch",
    entityId: batch.id,
    summary: `Batch ${batch.code}: given to the airline`,
    before: { status: batch.status, ...(newFlight ? { flightNumber: "" } : {}) },
    after: { status: to, ...(newFlight ? { flightNumber: newFlight } : {}) },
    branchId: batch.branchId,
  });
  return { ok: true };
});
