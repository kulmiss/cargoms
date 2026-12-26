import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { dayKey } from "@/lib/dates";
import { isOurFile } from "@/lib/storage";
import type { CurrentUser } from "@/lib/auth";
import { formatMoney, round2, toNum } from "@/lib/money";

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

/**
 * Locks the item and gives the money that is still owed for it right now. Call it inside the transaction, before the
 * money is saved: the price can change, or money can be given back, after the item was read.
 */
export async function lockDue(tx: Tx, shipmentId: string) {
  await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${shipmentId} FOR UPDATE`;
  const s = await tx.shipment.findUniqueOrThrow({
    where: { id: shipmentId },
    select: { total: true, payments: { select: { amount: true } } },
  });
  return round2(toNum(s.total) - s.payments.reduce((t, p) => t + toNum(p.amount), 0));
}

/**
 * The worker took the amount that was on the screen. If the price changed after that, saving the new amount would say
 * that more (or less) money was taken than the customer gave.
 */
export function checkSeenDue(seen: number | undefined, due: number, currency: string) {
  if (seen !== undefined && round2(seen) !== due)
    fail(409, `The amount to pay changed. It is ${formatMoney(due, currency)} now. Please check it, then save again.`);
}

/**
 * Saves money that goes back to the customer. It shows in the money check as minus.
 * Rule (16 Dec 2026): the money goes back from the branch that TOOK it, in the same money type.
 * Paid in two ways (cash first, then Telebirr)? Each part goes back the way it came, the newest first. Before, all of
 * it was taken from the newest way, so the money check showed less than zero there and too much cash.
 * payments: newest first. Gives how much each branch must give back.
 */
export async function giveMoneyBack(
  tx: Tx,
  rq: { shipmentId: string; askedById: string; askedByName: string; shipment: { currency: string } },
  payments: { amount: unknown; branchId: string; paymentTypeId: string }[],
  amount: number,
) {
  const parts = new Map<string, { branchId: string; paymentTypeId: string; left: number }>();
  // The newest payment decides the order, so first only the money that came in.
  for (const p of [...payments.filter((x) => toNum(x.amount) > 0), ...payments.filter((x) => toNum(x.amount) < 0)]) {
    const key = `${p.branchId}|${p.paymentTypeId}`;
    const part = parts.get(key) ?? { branchId: p.branchId, paymentTypeId: p.paymentTypeId, left: 0 };
    part.left = round2(part.left + toNum(p.amount));
    parts.set(key, part);
  }
  const out = new Map<string, { branchId: string; branchName: string; amount: number }>();
  let rest = amount;
  for (const p of parts.values()) {
    const back = Math.min(p.left, rest);
    if (back <= 0) continue;
    rest = round2(rest - back);
    const b = await tx.branch.findUniqueOrThrow({
      where: { id: p.branchId },
      select: { name: true, city: { select: { country: { select: { timeZone: true } } } } },
    });
    await tx.payment.create({
      data: {
        shipmentId: rq.shipmentId,
        branchId: p.branchId,
        userId: rq.askedById,
        userName: rq.askedByName,
        amount: -back,
        currency: rq.shipment.currency,
        paymentTypeId: p.paymentTypeId,
        dayKey: dayKey(new Date(), b.city.country.timeZone),
      },
    });
    const sum = out.get(p.branchId) ?? { branchId: p.branchId, branchName: b.name, amount: 0 };
    out.set(p.branchId, { ...sum, amount: round2(sum.amount + back) });
  }
  return [...out.values()];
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
