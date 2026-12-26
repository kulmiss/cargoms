// Fix a wrong category or weight on a saved item. The price changes, so the money must stay right:
//  - "Sender pays" and the price goes up: the sender pays the rest now (like when saving a new item).
//  - "Receiver pays": the receiver pays the new price at pickup.
//  - More was paid than the new price: the owner is asked for a refund of the difference.
// Only a branch manager can do this (the same right as "Cancel shipments"): before, the only way was
// to cancel the item and save it again, and that also needed the manager.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { can, type CurrentUser } from "@/lib/auth";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { MAX_MONEY } from "@/lib/limits";
import { loyaltyDiscount } from "@/lib/loyalty";
import { addVat } from "@/lib/tax";
import { boxPrice, round2, toNum } from "@/lib/money";
import { routePrices } from "@/modules/prices/service";
import { checkPaymentType, recordPayment } from "@/modules/payments/service";
import type { FullShipment } from "./service";

type BoxChange = { id: string; categoryId?: string; weightKg?: number | null };
type Payment = { paymentTypeId: string; proofUrl?: string | null };

export type PriceChange = {
  oldTotal: number;
  total: number;
  took: number;
  refund: number;
  /** The refund question that was made. */
  refundId: string | null;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  warnings: string[];
  dropWarnings: string[];
};

const sameWeight = (a: number | null, b: number | null) => (a ?? 0) === (b ?? 0);

/** Does this change touch a category or weight? If yes: check the rights and read what the price needs. */
export async function readPricing(user: CurrentUser, sh: FullShipment, boxes: BoxChange[], payment?: Payment) {
  const touched = boxes.some((b) => {
    const old = sh.boxes.find((x) => x.id === b.id);
    if (!old) return false;
    const w = old.weightKg == null ? null : toNum(old.weightKg);
    return (
      (b.categoryId !== undefined && b.categoryId !== old.categoryId) ||
      (b.weightKg !== undefined && !sameWeight(b.weightKg, w))
    );
  });
  if (!touched) return null;
  if (!can(user, "shipments.cancel"))
    fail(403, "Only a branch manager can change the category or weight, because the price changes.");
  if (sh.returnOfId) fail(400, "This is a trip back. It has no price to change.");
  const [prices, cats, settings, requestsOn] = await Promise.all([
    routePrices(sh.fromCityId, sh.toCityId),
    db.category.findMany(),
    getSettings(),
    isOn("requests"),
  ]);
  if (payment) await checkPaymentType(payment.paymentTypeId, sh.originBranch.city.countryId, payment.proofUrl);
  return { prices, cats, maxWeightKg: settings.maxWeightKg, requestsOn, payment };
}

/** Runs inside the change transaction, after the item is locked. */
export async function changeBoxPrices(
  tx: Prisma.TransactionClient,
  user: CurrentUser,
  sh: FullShipment,
  boxes: BoxChange[],
  p: NonNullable<Awaited<ReturnType<typeof readPricing>>>,
  expectTotal?: number,
): Promise<PriceChange | null> {
  // Read again: the item is locked now, so nobody can change these while we work.
  const now = await tx.shipment.findUniqueOrThrow({
    where: { id: sh.id },
    include: { boxes: { orderBy: { number: "asc" } }, payments: true },
  });
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  const warnings: string[] = [];
  const dropWarnings: string[] = [];
  const catName = (id: string) => p.cats.find((c) => c.id === id)?.name ?? "-";
  let subtotal = 0;
  for (const old of now.boxes) {
    const b = boxes.find((x) => x.id === old.id);
    const oldWeight = old.weightKg == null ? null : toNum(old.weightKg);
    const categoryId = b?.categoryId ?? old.categoryId;
    const weightKg = b?.weightKg === undefined ? oldWeight : b.weightKg;
    if (categoryId === old.categoryId && sameWeight(weightKg, oldWeight)) {
      subtotal += toNum(old.price); // not changed: it keeps the price it was saved with
      continue;
    }
    const n = old.number;
    const cat = p.cats.find((c) => c.id === categoryId);
    if (!cat || (!cat.active && categoryId !== old.categoryId)) fail(400, `Box ${n}: please pick a category.`);
    const amount = p.prices[categoryId]?.[now.currency] ?? null;
    if (amount == null)
      fail(400, `Box ${n}: there is no price for "${cat!.name}" on this route in ${now.currency}. Add it on Prices.`);
    if (cat!.mode === "KG" && !weightKg)
      fail(400, `Box ${n}: "${cat!.name}" is priced per kg. Please type the weight.`);
    // Only the weight of a box with a fixed price changed: the price stays as it was saved.
    const price =
      categoryId === old.categoryId && cat!.mode !== "KG"
        ? toNum(old.price)
        : boxPrice({ categoryId, mode: cat!.mode, amount, weightKg })!;
    subtotal += price;
    await tx.box.update({ where: { id: old.id }, data: { categoryId, weightKg, price } });
    before[`box${n} price`] = { category: catName(old.categoryId), weightKg: oldWeight, price: toNum(old.price) };
    after[`box${n} price`] = { category: cat!.name, weightKg, price };
    dropWarnings.push(`Box ${n} is `);
    if (weightKg && weightKg > p.maxWeightKg)
      warnings.push(`Box ${n} is ${weightKg} kg. This is over the max weight (${p.maxWeightKg} kg).`);
  }
  if (!Object.keys(after).length) return null;
  subtotal = round2(subtotal);
  if (subtotal > MAX_MONEY) fail(400, "The price is too big. Please check the weight.");

  const oldTotal = toNum(now.total);
  const loyaltyOff = now.loyaltyUsed ? loyaltyDiscount(subtotal, now.loyaltyPercent ?? 0) : 0;
  const discount = toNum(now.discount);
  if (discount > round2(subtotal - loyaltyOff))
    fail(400, "The new price is lower than the discount on this item. Please cancel it and save it again.");
  // The VAT % of the day the item was saved, also when it changed in Settings since then.
  const { vat, total } = addVat(round2(subtotal - loyaltyOff - discount), toNum(now.vatPercent));
  if (expectTotal !== undefined && round2(expectTotal) !== total)
    fail(409, `The new price is ${total} ${now.currency}. Please check it and save again.`);
  const paid = round2(now.payments.reduce((t, x) => t + toNum(x.amount), 0));

  if (total !== oldTotal) {
    // A refund that waits for an answer was asked for the old price. Two different amounts would mix up the money.
    const waiting = await tx.ownerRequest.findFirst({
      where: { shipmentId: sh.id, type: "REFUND", status: "WAITING" },
      select: { id: true },
    });
    if (waiting) fail(400, "A refund question for this item waits for an answer. Please wait for the answer first.");
    if (now.payer === "SENDER" && paid < oldTotal)
      fail(400, "Money for this item was given back. Please cancel it and save it again.");
  }

  let took = 0;
  let refund = 0;
  let refundId: string | null = null;
  const changed = total !== oldTotal;
  if (changed && total > paid && now.payer === "SENDER") {
    // The sender pays the rest now, at the sending branch.
    if (!can(user, "payments.take")) fail(403, "The price is higher now, and you are not allowed to take money.");
    if (!p.payment)
      fail(400, `The price is higher now. Please take ${round2(total - paid)} ${now.currency} from the sender.`);
    took = round2(total - paid);
    await recordPayment(tx, {
      shipmentId: sh.id,
      branchId: sh.originBranchId,
      timeZone: sh.originBranch.city.country.timeZone,
      user,
      amount: took,
      currency: now.currency,
      paymentTypeId: p.payment!.paymentTypeId,
      proofUrl: p.payment!.proofUrl,
    });
  } else if (changed && paid > total) {
    if (!p.requestsOn)
      fail(400, "The price is lower now, but refunds are turned off. Please cancel this item and save it again.");
    refund = round2(paid - total);
    const ask = await tx.ownerRequest.create({
      data: {
        type: "REFUND",
        shipmentId: sh.id,
        branchId: sh.originBranchId,
        reason: `The price changed from ${oldTotal} to ${total} ${now.currency} (wrong category or weight).`,
        amount: refund,
        askedById: user.id,
        askedByName: user.name,
      },
    });
    refundId = ask.id;
  }
  await tx.shipment.update({
    where: { id: sh.id },
    data: {
      subtotal,
      loyaltyDiscount: loyaltyOff,
      vat,
      total,
      // "Sender pays" is always paid now. "Receiver pays" only when enough money came in before (or it is free now).
      ...(changed ? { paid: now.payer === "SENDER" || paid >= total } : {}),
    },
  });
  if (vat !== toNum(now.vat)) {
    before.vat = toNum(now.vat);
    after.vat = vat;
  }
  before.total = oldTotal;
  after.total = total;
  if (took) after.took = took;
  if (refund) after.refundAsked = refund;
  return { oldTotal, total, took, refund, refundId, before, after, warnings, dropWarnings };
}
