import { db } from "@/lib/db";
import { insideText } from "@/lib/item-tag";
import { fail } from "@/lib/api";
import type { CurrentUser } from "@/lib/auth";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { notifyReady } from "../messages/notify";
import { loadShipment } from "../shipments/service";
import { makeReturnTrip, tellReturnTrip } from "../returns/service";
import { addAlert } from "@/lib/alerts";
import { many } from "@/lib/plural";
import { isLost } from "@/lib/lost";
import { tellDriver } from "../drivers/service";

export const STEP_ORDER = ["AT_BRANCH", "AT_AIRPORT", "ARRIVED", "DONE"] as const;

export async function newBatchCode(cityCode: string) {
  const n = await db.batch.count({ where: { code: { startsWith: `B-${cityCode}-` } } });
  for (let i = n + 1; i < n + 50; i++) {
    const code = `B-${cityCode}-${String(i).padStart(4, "0")}`;
    if (!(await db.batch.findUnique({ where: { code } }))) return code;
  }
  return `B-${cityCode}-${Date.now().toString().slice(-6)}`;
}

export async function loadBatch(id: string, user: CurrentUser) {
  const b = await db.batch.findUnique({
    where: { id },
    include: { branch: { include: { city: { include: { country: true } } } } },
  });
  if (!b) fail(404, "Batch not found.");
  const toCity = await db.city.findUnique({ where: { id: b!.toCityId } });
  const isOrigin = canSeeBranch(user, b!.branchId);
  const isDest = user.allBranches || (!!user.cityId && user.cityId === b!.toCityId);
  if (!isOrigin && !isDest) fail(404, "Batch not found.");
  return { batch: b!, toCity: toCity!, isOrigin };
}

/** After a scan or a change, move the batch to the right step. */
export async function refreshBatch(batchId: string) {
  const b = await db.batch.findUnique({
    where: { id: batchId },
    include: { shipments: { where: { status: { notIn: ["CANCELLED"] } }, select: { status: true } } },
  });
  if (!b) return;
  // Every item in it ended (all boxes lost): nothing more can come from this flight.
  if (!b.shipments.length) {
    await db.batch.updateMany({
      where: { id: b.id, status: { in: ["AT_AIRPORT", "FLYING", "ARRIVED"] } },
      data: { status: "DONE", doneAt: new Date() },
    });
    return;
  }
  const all = (s: string[]) => b.shipments.every((x) => s.includes(x.status));
  if (b.status !== "DONE" && all(["READY", "PICKED_UP", "RETURNED"])) {
    await db.batch.updateMany({
      where: { id: b.id, status: { not: "DONE" } },
      data: { status: "DONE", doneAt: new Date(), arrivedAt: b.arrivedAt ?? new Date() },
    });
  } else if (
    (b.status === "FLYING" || b.status === "AT_AIRPORT") &&
    b.shipments.some((x) => ["ARRIVED", "READY", "PICKED_UP"].includes(x.status))
  ) {
    // Another scan at the same moment may have finished the batch: "Done" must not go back to "Arrived".
    await db.batch.updateMany({
      where: { id: b.id, status: { in: ["FLYING", "AT_AIRPORT"] } },
      data: { status: "ARRIVED", arrivedAt: new Date() },
    });
  }
}

/** A shipment is READY when all its boxes are scanned in at the pickup branch. A lost box does not stop the others. */
export async function checkReady(shipmentId: string, user: CurrentUser): Promise<boolean> {
  const s = await loadShipment(shipmentId);
  if (!s || ["READY", "PICKED_UP", "CANCELLED", "RETURNED"].includes(s.status)) return false;
  if (s.boxes.some((b) => b.branchInAt) && s.boxes.every((b) => b.branchInAt || isLost(b))) {
    // The owner said "send it back" while it was on the way. It is here now: it does not become READY
    // (the receiver gets no message), the trip back starts.
    if (s.decision === "RETURN") {
      const trip = await db.$transaction(async (tx) => {
        const won = await tx.shipment.updateMany({
          where: { id: s.id, status: { notIn: ["READY", "PICKED_UP", "CANCELLED", "RETURNED"] } },
          data: { status: "RETURNED" },
        });
        return won.count ? makeReturnTrip(tx, s, user) : null;
      });
      if (trip) await tellReturnTrip(s, trip, user);
      return false;
    }
    // Only one scan may make it READY (two last boxes can be scanned at the same moment).
    const won = await db.shipment.updateMany({
      where: {
        id: s.id,
        status: { notIn: ["READY", "PICKED_UP", "CANCELLED", "RETURNED"] },
        // "Send it back" was said at this same moment: do it again, the other way.
        OR: [{ decision: null }, { decision: { not: "RETURN" } }],
      },
      data: { status: "READY", readyAt: new Date() },
    });
    if (!won.count) {
      const now = await db.shipment.findUnique({ where: { id: s.id }, select: { decision: true, status: true } });
      if (now?.decision === "RETURN" && ["AT_AIRPORT", "FLYING", "ARRIVED"].includes(now.status))
        return checkReady(shipmentId, user);
      return false;
    }
    await logActivity({
      user,
      action: "shipment.ready",
      entity: "shipment",
      entityId: s.id,
      summary: `${s.code} is ready to pick up`,
      branchId: s.destBranchId,
    });
    void notifyReady(s.id).catch((e) => console.error("notify ready", e));
    return true;
  }
  return false;
}

/** The boxes of this batch and their scans (missing list). A lost box is not in it: nobody looks for it any more. */
export async function missingBoxes(batchId: string, destBranchId?: string | null) {
  const ships = await db.shipment.findMany({
    where: { batchId, status: { notIn: ["CANCELLED"] }, ...(destBranchId ? { destBranchId } : {}) },
    select: {
      id: true,
      code: true,
      destBranch: { select: { name: true } },
      boxes: {
        select: {
          number: true,
          tagNames: true,
          description: true,
          takenAt: true,
          givenAt: true,
          airportOutAt: true,
          airportInAt: true,
          branchInAt: true,
          lostAt: true,
        },
      },
    },
  });
  const out: {
    shipmentId: string;
    code: string;
    box: number;
    description: string;
    branch: string;
    taken: boolean;
    given: boolean;
    out: boolean;
    airport: boolean;
    branchIn: boolean;
  }[] = [];
  for (const s of ships)
    for (const b of s.boxes.filter((x) => !isLost(x)))
      out.push({
        shipmentId: s.id,
        code: s.code,
        box: b.number,
        description: insideText(b),
        branch: s.destBranch.name,
        taken: !!b.takenAt,
        given: !!b.givenAt,
        out: !!b.airportOutAt,
        airport: !!b.airportInAt,
        branchIn: !!b.branchInAt,
      });
  return out;
}

export async function alertMissing(batchId: string, code: string, branchId: string, n: number) {
  await addAlert({
    type: "missing",
    level: "warn",
    title: `${many(n, "box", "boxes")} missing from batch ${code}`,
    body: "Some boxes were not scanned after arrival. Please check with the airline.",
    link: `/batches/${batchId}`,
    branchId,
    permission: "batches.view",
  });
}

/** The batch was given to the airline: batch, items and boxes move to "At airport". */
/**
 * The batch is "At airport" by itself when every box in it is with the airline.
 * Called after the last box is scanned, and also after an item is taken out of the batch
 * (cancelled, returned, or taken out by the manager): the boxes left may all be with the airline already.
 * Returns true when this call moved the batch.
 */
export async function atAirportIfAllOut(
  batchId: string,
  user: CurrentUser,
  batch?: { code: string; branchId: string; status: string },
  at = new Date(), // when the last box was given (a scan can come later)
) {
  const b = batch ?? (await db.batch.findUnique({ where: { id: batchId } }));
  if (!b || b.status !== "AT_BRANCH") return false;
  const all = await missingBoxes(batchId, null);
  if (!all.length || !all.every((x) => x.out)) return false;
  // Two last boxes scanned at the same moment: only one moves the batch (and logs it).
  const moved = await markAtAirport(batchId, at);
  if (moved)
    await logActivity({
      user,
      action: "batch.status",
      entity: "batch",
      entityId: batchId,
      summary: `Batch ${b.code}: all boxes given to the airline`,
      before: { status: "AT_BRANCH" },
      after: { status: "AT_AIRPORT" },
      branchId: b.branchId,
    });
  return moved;
}

/** newFlight = a flight number typed together with this step. It is saved only when the batch has none yet. */
export async function markAtAirport(batchId: string, at = new Date(), newFlight?: string) {
  const won = await db.$transaction(async (tx) => {
    // The batch first, then its items: the same order as when items are added or taken out. In the other order, the
    // two at the same moment waited for each other, and one worker saw "Something went wrong".
    await tx.$executeRaw`SELECT id FROM "Batch" WHERE id = ${batchId} FOR UPDATE`;
    // Lock the batch's items, so a change that is being saved right now finishes before they leave
    // (and a change that comes later sees "At airport" and is refused).
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE "batchId" = ${batchId} ORDER BY id FOR UPDATE`;
    // Only one click (or the last scan) moves the batch.
    const won = await tx.batch.updateMany({
      where: { id: batchId, status: "AT_BRANCH", ...(newFlight ? { flightNumber: "" } : {}) },
      data: { status: "AT_AIRPORT", atAirportAt: at, ...(newFlight ? { flightNumber: newFlight } : {}) },
    });
    if (!won.count) return false;
    await tx.shipment.updateMany({ where: { batchId, status: "IN_BATCH" }, data: { status: "AT_AIRPORT" } });
    await tx.box.updateMany({
      where: { shipment: { batchId }, airportOutAt: null, lostAt: null },
      data: { airportOutAt: at },
    });
    return true;
  });
  // From now on the trip is in "My trips" of the driver in the other city.
  if (won) {
    const b = await db.batch.findUnique({ where: { id: batchId }, select: { code: true, driverInId: true } });
    if (b) await tellDriver(b.driverInId, "NEW", b.code, "Bring it from the airport. It is with the airline now.");
  }
  return won;
}
