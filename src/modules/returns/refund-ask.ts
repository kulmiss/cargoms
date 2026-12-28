// An item ends without a delivery (cancelled, or all its boxes are lost): the paid money waits for a yes or no.
import type { Prisma } from "@prisma/client";
import type { CurrentUser } from "@/lib/auth";
import { addAlert } from "@/lib/alerts";
import { emailRefund } from "@/modules/email/alerts";
import { isOn } from "@/lib/features";
import { round2, toNum } from "@/lib/money";

/** Runs inside the transaction that ends the item. Returns how much was paid and the question about it. */
export async function askFullRefund(
  tx: Prisma.TransactionClient,
  sh: { id: string; originBranchId: string },
  reason: string,
  user: CurrentUser,
) {
  // Count the money AFTER the item ended: a payment may have been taken at this same moment.
  const pays = await tx.payment.findMany({ where: { shipmentId: sh.id }, select: { amount: true } });
  const paid = round2(pays.reduce((t, p) => t + toNum(p.amount), 0));
  // If a refund question is already waiting, do not ask a second time (the money must go back only once).
  const waiting = await tx.ownerRequest.findFirst({
    where: { shipmentId: sh.id, type: "REFUND", status: "WAITING" },
    select: { id: true },
  });
  // A smaller refund may be waiting (the price was made lower). Now all the money should go back.
  if (paid > 0 && waiting)
    await tx.ownerRequest.updateMany({
      where: { id: waiting.id, status: "WAITING" },
      data: { amount: paid, reason },
    });
  // Also when "Refunds and returns" is turned off: the question waits there, so the money is never forgotten.
  if (paid <= 0 || waiting) return { paid, refundId: waiting?.id ?? "" };
  const ask = await tx.ownerRequest.create({
    data: {
      type: "REFUND",
      shipmentId: sh.id,
      branchId: sh.originBranchId,
      reason,
      amount: paid,
      askedById: user.id,
      askedByName: user.name,
    },
  });
  return { paid, refundId: ask.id };
}

export async function tellRefundAsked(code: string, what: string, refundId: string) {
  const requestsOn = await isOn("requests");
  await addAlert({
    type: "refund",
    level: "warn",
    title: `Refund asked: ${code}`,
    body: `${what} ${requestsOn ? "Please say yes or no." : 'Turn on "Refunds and returns" in Feature Switches to answer.'}`,
    link: requestsOn ? `/requests?answer=${refundId}` : "/features",
    permission: "requests.decide",
  });
  emailRefund(refundId);
}
