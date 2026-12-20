import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { dayKey } from "@/lib/dates";
import { isOurFile } from "@/lib/storage";
import type { CurrentUser } from "@/lib/auth";

type Tx = Prisma.TransactionClient;

/** Check a payment type can be used in this country, and the photo rule. */
export async function checkPaymentType(paymentTypeId: string, countryId: string, proofUrl?: string | null) {
  const t = await db.paymentType.findUnique({ where: { id: paymentTypeId } });
  if (!t || !t.active) fail(400, "Please pick how the customer pays.");
  if (t!.countryId && t!.countryId !== countryId) fail(400, `${t!.name} is not used in this country.`);
  if (t!.needsPhoto && !proofUrl) fail(400, `Please take a photo of the ${t!.name} payment proof.`);
  if (!isOurFile(proofUrl)) fail(400, "Bad photo. Please take the photo again.");
  return t!;
}

export async function recordPayment(
  tx: Tx,
  p: {
    shipmentId: string;
    branchId: string;
    timeZone: string;
    user: CurrentUser;
    amount: number;
    currency: string;
    paymentTypeId: string;
    proofUrl?: string | null;
  },
) {
  return tx.payment.create({
    data: {
      shipmentId: p.shipmentId,
      branchId: p.branchId,
      userId: p.user.id,
      userName: p.user.name,
      amount: p.amount,
      currency: p.currency,
      paymentTypeId: p.paymentTypeId,
      proofUrl: p.proofUrl ?? null,
      dayKey: dayKey(new Date(), p.timeZone),
    },
  });
}
