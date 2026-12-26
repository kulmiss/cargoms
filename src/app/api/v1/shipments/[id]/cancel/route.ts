import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { isOn } from "@/lib/features";
import { addAlert } from "@/lib/alerts";
import { toNum, round2 } from "@/lib/money";
import { loadShipment, isEditable } from "@/modules/shipments/service";
import { uncountShipment } from "@/modules/loyalty/service";
import { atAirportIfAllOut } from "@/modules/batches/service";
import { closeReturnAsk } from "@/modules/returns/not-picked-up";

const Schema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Please write why you cancel.")
    .max(200, "The reason is too long (200 letters max)."),
});

// Only a branch manager can cancel. If money was paid, the owner decides about the refund.
export const POST = route({ perm: "shipments.cancel" }, async ({ req, user, params }) => {
  const { reason } = await body(req, Schema);
  const s = await loadShipment(params.id);
  if (!s || !canSeeBranch(user, s.originBranchId)) fail(404, "Shipment not found.");
  const sh = s!;
  if (sh.returnOfId) fail(400, "This is a trip back to the sender. It cannot be cancelled. Please send it.");
  if (sh.status === "CANCELLED") fail(400, "This shipment is cancelled already.");
  if (!isEditable(sh.status)) fail(400, "This shipment has left the branch. It cannot be cancelled now.");
  if (sh.boxes.some((b) => b.airportOutAt))
    fail(400, "A box of this item is already with the airline. It cannot be cancelled now.");
  let paid = 0;
  let refundId = "";
  await db.$transaction(async (tx) => {
    // Lock the item first: a box may be scanned out to the airline at this same moment. The check below
    // then sees that scan (before, both could win: a cancelled item with a box at the airline).
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${sh.id} FOR UPDATE`;
    // Only one click can cancel (no second refund request).
    // Not when a box was just given to the airline.
    const won = await tx.shipment.updateMany({
      where: { id: sh.id, status: { in: ["SAVED", "IN_BATCH"] }, boxes: { none: { airportOutAt: { not: null } } } },
      data: { status: "CANCELLED", cancelReason: reason, batchId: null },
    });
    if (!won.count) fail(409, "This shipment was just changed by someone else. Please open it again.");
    // Loyalty: a cancelled shipment does not count. If it used a reward, the customer gets it back.
    await uncountShipment(tx, sh);
    // A "Return it?" question that still waits has no meaning now: close it.
    await closeReturnAsk(tx, sh.id, "The item was cancelled. It does not need to be returned.");
    // Count the money AFTER the cancel won: a payment may have been taken at this same moment.
    const pays = await tx.payment.findMany({ where: { shipmentId: sh.id }, select: { amount: true } });
    paid = round2(pays.reduce((t, p) => t + toNum(p.amount), 0));
    // If a refund question is already waiting, do not ask a second time (the money must go back only once).
    const waiting = await tx.ownerRequest.findFirst({
      where: { shipmentId: sh.id, type: "REFUND", status: "WAITING" },
      select: { id: true },
    });
    // A smaller refund may be waiting (the price was made lower). Now all the money should go back.
    if (paid > 0 && waiting)
      await tx.ownerRequest.updateMany({
        where: { id: waiting.id, status: "WAITING" },
        data: { amount: paid, reason: `Cancelled: ${reason}` },
      });
    // Also when "Refunds and returns" is turned off: the question waits there, so the money is never forgotten.
    refundId = waiting?.id ?? "";
    if (paid > 0 && !waiting) {
      const ask = await tx.ownerRequest.create({
        data: {
          type: "REFUND",
          shipmentId: sh.id,
          branchId: sh.originBranchId,
          reason: `Cancelled: ${reason}`,
          amount: paid,
          askedById: user.id,
          askedByName: user.name,
        },
      });
      refundId = ask.id;
    }
  });
  await logActivity({
    user,
    action: "shipment.cancel",
    entity: "shipment",
    entityId: sh.id,
    summary: `Cancelled ${sh.code}: ${reason}`,
    before: { status: sh.status },
    after: { status: "CANCELLED", reason },
    branchId: sh.originBranchId,
  });
  // The item left its batch. If every box left in the batch is already with the airline, the batch is "At airport".
  if (sh.batchId) await atAirportIfAllOut(sh.batchId, user);
  if (paid > 0) {
    const requestsOn = await isOn("requests");
    await addAlert({
      type: "refund",
      level: "warn",
      title: `Refund asked: ${sh.code}`,
      body: `${sh.originBranch.name} cancelled a paid shipment (${paid} ${sh.currency}). ${
        requestsOn ? "Please say yes or no." : 'Turn on "Refunds and returns" in Feature Switches to answer.'
      }`,
      link: requestsOn ? `/requests?answer=${refundId}` : "/features",
      permission: "requests.decide",
    });
  }
  return { ok: true, refundAsked: paid > 0 };
});
