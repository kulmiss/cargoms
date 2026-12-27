// A returned item goes back to the sending branch as its own shipment (a "trip back"):
// from the pickup branch to the sending branch, with its own code. So it uses everything that already works:
// flight batches, drivers, scanning, "Coming to my branch", the tracking page, the "ready" message and Pick up.
// The old stickers still work: a scan of the old code finds the trip back (see api/v1/scan).
// The first shipment stays "Returned", with its money and history.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { addAlert } from "@/lib/alerts";
import { logActivity } from "@/lib/activity";
import { round2, toNum } from "@/lib/money";
import { isLost } from "@/lib/lost";
import { newCode, type FullShipment } from "@/modules/shipments/service";
import { notifyReturn } from "@/modules/messages/notify";

export type ReturnTrip = { id: string; code: string };

/**
 * Make the trip back. Runs inside the transaction that marks the item "Returned".
 * (returnOfId is unique, so one item can never get two trips back.)
 */
export async function makeReturnTrip(
  tx: Prisma.TransactionClient,
  sh: FullShipment,
  user: CurrentUser,
): Promise<ReturnTrip> {
  const paid = round2(sh.payments.reduce((t, p) => t + toNum(p.amount), 0));
  const due = round2(toNum(sh.total) - paid);
  const note = [
    `Trip back of ${sh.code}. Give it to the sender.`,
    due > 0 ? `The first trip was not paid (${due} ${sh.currency}).` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return tx.shipment.create({
    data: {
      code: await newCode(sh.destBranch.city.code, tx),
      returnOfId: sh.id,
      originBranchId: sh.destBranchId,
      destBranchId: sh.originBranchId,
      fromCityId: sh.toCityId,
      toCityId: sh.fromCityId,
      // On the way back the people change places: the sender takes the item now.
      senderId: sh.receiverId,
      senderName: sh.receiverName || sh.receiver.name,
      receiverId: sh.senderId,
      receiverName: sh.senderName || sh.sender.name,
      // The trip back is free. No loyalty, no payment.
      payer: "SENDER",
      currency: sh.currency,
      subtotal: 0,
      total: 0,
      paid: true,
      note,
      createdById: user.id,
      boxes: {
        create: sh.boxes.map((b) => ({
          number: b.number, // the same numbers as on the old stickers
          categoryId: b.categoryId,
          tagIds: b.tagIds,
          tagNames: b.tagNames,
          description: b.description,
          declaredValue: b.declaredValue,
          weightKg: b.weightKg,
          price: 0,
          photoUrl: b.photoUrl,
          lostAt: isLost(b) ? b.lostAt : null, // it did not come, so it can not go back
        })),
      },
    },
    select: { id: true, code: true },
  });
}

/** After the trip back is saved: the log, an alert for the branch that must send it, and one message to the sender. */
export async function tellReturnTrip(sh: FullShipment, trip: ReturnTrip, user: CurrentUser) {
  await logActivity({
    user,
    action: "shipment.return_trip",
    entity: "shipment",
    entityId: trip.id,
    summary: `${sh.code} goes back to ${sh.originBranch.name}. New code: ${trip.code}`,
    after: { returnOf: sh.code, code: trip.code },
    branchId: sh.destBranchId,
  });
  await addAlert({
    type: "return_trip",
    level: "warn",
    title: `Send ${sh.code} back to ${sh.originBranch.name}`,
    body: `Its new code is ${trip.code}. Put it in a flight batch to ${sh.originBranch.city.name}. The old sticker still works.`,
    link: `/shipments?open=${trip.id}`,
    branchId: sh.destBranchId,
    permission: "shipments.view",
  });
  void notifyReturn(trip.id).catch((e) => console.error("notify return", e));
}

/**
 * A box that was lost came to the pickup branch after the trip back was made. If the other boxes are still there, it
 * goes back with them. null = they left already.
 */
export function joinReturnTrip(shipmentId: string, number: number): Promise<ReturnTrip | null> {
  return db.$transaction(async (tx) => {
    // Lock the trip back, so it does not leave at this same moment.
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE "returnOfId" = ${shipmentId} FOR UPDATE`;
    const trip = await tx.shipment.findUnique({
      where: { returnOfId: shipmentId },
      select: { id: true, code: true, status: true },
    });
    if (!trip || !["SAVED", "IN_BATCH"].includes(trip.status)) return null;
    await tx.box.updateMany({ where: { shipmentId: trip.id, number }, data: { lostAt: null } });
    return trip;
  });
}

/** The trip back of an item, if it has one. */
export function returnTripOf(shipmentId: string) {
  return db.shipment.findUnique({ where: { returnOfId: shipmentId }, select: { id: true, code: true, status: true } });
}
