import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch, can } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { toNum, round2 } from "@/lib/money";
import { loadShipment } from "@/modules/shipments/service";
import { checkPaymentType, checkSeenDue, lockDue, recordPayment } from "@/modules/payments/service";
import { notifyPickedUp } from "@/modules/messages/notify";
import { refreshBatch } from "@/modules/batches/service";
import { closeNotPickedUp, closeReturnAsk } from "@/modules/returns/not-picked-up";

const Schema = z.object({
  idChecked: z.literal(true, { message: "Please check the ID card first." }),
  who: z.enum(["receiver", "other"]),
  otherName: z.string().trim().max(100, "The name is too long.").optional(),
  approvedHow: z.enum(["SMS", "CALL"]).optional(),
  payment: z.object({ paymentTypeId: z.string(), proofUrl: z.string().nullable().optional() }).optional(),
  // The amount on the worker's screen (0 = nothing to pay). Nothing is saved if it is different now.
  expectDue: z.number().optional(),
});

// Give the item to the receiver. Nothing about the ID is saved.
export const POST = route({ perm: "pickup.do", feature: "pickup" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const s = await loadShipment(params.id);
  if (!s || !canSeeBranch(user, s.destBranchId)) fail(404, "This item is not for your branch.");
  const sh = s!;
  if (sh.status === "PICKED_UP") fail(400, "This item was already picked up.");
  if (sh.status !== "READY")
    fail(
      400,
      sh.status === "ARRIVED"
        ? "Not all boxes are scanned in at the branch yet. Scan them first."
        : "This item is not ready to pick up.",
    );
  if (sh.decision === "RETURN") fail(400, "This item must be sent back. Do not give it out.");
  if (d.who === "other") {
    if (!d.otherName || d.otherName.length < 3) fail(400, "Please type the name of the person who picks up.");
    if (!d.approvedHow) fail(400, "The receiver must agree first (by SMS reply or a call).");
  }
  const paid = round2(sh.payments.reduce((t, p) => t + toNum(p.amount), 0));
  const due = round2(toNum(sh.total) - paid);
  checkSeenDue(d.expectDue, Math.max(0, due), sh.currency);
  if (due > 0) {
    if (!can(user, "payments.take"))
      fail(
        403,
        `This item is not paid yet (${due} ${sh.currency}). You are not allowed to take money. Ask a coworker who can take money.`,
      );
    // Rule (16 Dec 2026): a branch takes money only in its own country's money type. This happens when the sender
    // paid in the sending country and the owner said yes to a refund: the money must be taken there again.
    if (!sh.destBranch.city.country.currencies.includes(sh.currency))
      fail(
        400,
        `This item is not paid yet (${due} ${sh.currency}). ${sh.destBranch.name} cannot take ${sh.currency}. Ask ${sh.originBranch.name} to take the payment first.`,
      );
    if (!d.payment) fail(400, `Please take the payment first: ${due} ${sh.currency}.`);
    await checkPaymentType(d.payment!.paymentTypeId, sh.destBranch.city.countryId, d.payment!.proofUrl);
  }
  const pickedUpBy =
    d.who === "receiver"
      ? "receiver"
      : `${d.otherName} (receiver agreed by ${d.approvedHow === "SMS" ? "SMS" : "call"})`;
  const now = new Date();
  await db.$transaction(async (tx) => {
    // The money may have just been given back (or taken): then this item must not go out as "paid".
    if ((await lockDue(tx, sh.id)) !== due)
      fail(409, "This item was just picked up or paid by someone else. Please open it again.");
    // Only one click can win. If money is due, it must still be unpaid (no payment taken in the meantime).
    const upd = await tx.shipment.updateMany({
      where: { id: sh.id, status: "READY", ...(due > 0 ? { paid: false } : {}) },
      data: { status: "PICKED_UP", pickedUpAt: now, pickedUpBy, paid: true },
    });
    if (!upd.count) fail(409, "This item was just picked up or paid by someone else. Please open it again.");
    await closeNotPickedUp(tx, { shipmentId: sh.id }, "The item was picked up.");
    await closeReturnAsk(tx, sh.id, "The item was picked up. It cannot be returned now.");
    if (due > 0)
      await recordPayment(tx, {
        shipmentId: sh.id,
        branchId: sh.destBranchId,
        timeZone: sh.destBranch.city.country.timeZone,
        user,
        amount: due,
        currency: sh.currency,
        paymentTypeId: d.payment!.paymentTypeId,
        proofUrl: d.payment!.proofUrl,
      });
    await tx.scan.create({
      data: { shipmentId: sh.id, step: "PICKED_UP", branchId: sh.destBranchId, userId: user.id, userName: user.name },
    });
  });
  await logActivity({
    user,
    action: "pickup.done",
    entity: "shipment",
    entityId: sh.id,
    summary: `Gave ${sh.code} to ${d.who === "receiver" ? `the receiver (${sh.receiverName || sh.receiver.name})` : pickedUpBy}${due > 0 ? `, took ${due} ${sh.currency}` : ""}`,
    after: { pickedUpBy, paid: due },
    branchId: sh.destBranchId,
  });
  if (sh.batchId) await refreshBatch(sh.batchId);
  // A trip back: the person who sent it back does not need a message.
  if (!sh.returnOfId) void notifyPickedUp(sh.id).catch((e) => console.error("notify picked up", e));
  return { ok: true, took: due > 0 ? due : 0 };
});
