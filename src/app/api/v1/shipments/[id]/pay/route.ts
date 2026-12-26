import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { toNum, round2 } from "@/lib/money";
import { loadShipment } from "@/modules/shipments/service";
import { checkPaymentType, checkSeenDue, lockDue, recordPayment } from "@/modules/payments/service";

const Schema = z.object({
  paymentTypeId: z.string().min(1, "Please pick how the customer pays."),
  proofUrl: z.string().nullable().optional(),
  // The amount on the worker's screen. Nothing is saved if it is different now.
  expectDue: z.number().optional(),
});

// Take the money that is still owed (for example the receiver pays at pickup).
export const POST = route({ perm: "payments.take" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const s = await loadShipment(params.id);
  if (!s || !(canSeeBranch(user, s.originBranchId) || canSeeBranch(user, s.destBranchId)))
    fail(404, "Shipment not found.");
  const sh = s!;
  if (sh.status === "CANCELLED" || sh.status === "RETURNED") fail(400, "This shipment is cancelled or returned.");
  // Rule (22 Dec 2026): after it is returned nobody can ask for a refund, so no money is taken for it.
  if (sh.decision === "RETURN") fail(400, "This item must go back to the sender. Do not take money for it.");
  const paid = round2(sh.payments.reduce((t, p) => t + toNum(p.amount), 0));
  const due = round2(toNum(sh.total) - paid);
  if (due <= 0) fail(400, "This shipment is already paid.");
  checkSeenDue(data.expectDue, due, sh.currency);
  // Money is taken at the worker's branch (receiver pays at the pickup branch).
  const branch =
    user.branchId && (user.branchId === sh.destBranchId || user.branchId === sh.originBranchId)
      ? user.branchId === sh.destBranchId
        ? sh.destBranch
        : sh.originBranch
      : sh.payer === "RECEIVER"
        ? sh.destBranch
        : sh.originBranch;
  // Rule (16 Dec 2026): a branch takes money only in its own country's money type. A "receiver pays" item
  // going to another country is priced in that country's money, so it is paid at the pickup branch.
  if (!branch.city.country.currencies.includes(sh.currency))
    fail(
      400,
      `${branch.name} cannot take ${sh.currency}. The receiver pays at the pickup branch (${sh.destBranch.name}). Or cancel and save the item again with "Sender pays".`,
    );
  await checkPaymentType(data.paymentTypeId, branch.city.countryId, data.proofUrl);
  await db.$transaction(async (tx) => {
    // The price may have just changed: never take the old amount.
    if ((await lockDue(tx, sh.id)) !== due)
      fail(409, "The price or the money of this shipment just changed. Please open it again.");
    // Mark it paid first. If two clicks come at the same moment, only one can do this.
    // Also not when the item was just cancelled (by a manager at this same moment).
    const won = await tx.shipment.updateMany({
      where: {
        id: sh.id,
        paid: false,
        status: { notIn: ["CANCELLED", "RETURNED"] },
        OR: [{ decision: null }, { decision: { not: "RETURN" } }],
      },
      data: { paid: true },
    });
    if (!won.count) fail(409, "This shipment was just paid, cancelled or sent back. Please open it again.");
    await recordPayment(tx, {
      shipmentId: sh.id,
      branchId: branch.id,
      timeZone: branch.city.country.timeZone,
      user,
      amount: due,
      currency: sh.currency,
      paymentTypeId: data.paymentTypeId,
      proofUrl: data.proofUrl,
    });
  });
  await logActivity({
    user,
    action: "payment.take",
    entity: "shipment",
    entityId: sh.id,
    summary: `Took ${due} ${sh.currency} for ${sh.code}`,
    after: { amount: due, currency: sh.currency, paymentTypeId: data.paymentTypeId },
    branchId: branch.id,
  });
  return { ok: true, amount: due };
});
