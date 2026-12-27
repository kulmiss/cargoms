import { randomInt } from "crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import type { CurrentUser } from "@/lib/auth";
import { normalizePhone, phoneSize } from "@/lib/phone";
import { boxPrice, round2, toNum } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { isOn } from "@/lib/features";
import { can } from "@/lib/auth";
import { routePrices } from "../prices/service";
import { checkPaymentType, recordPayment } from "../payments/service";
import type { ShipmentInput } from "./schema";
import { forbiddenHits } from "@/lib/rules";
import { MAX_MONEY } from "@/lib/limits";
import { takeForShipment } from "../supplies/service";
import { addVat, taxOf, vatPercentOf } from "@/lib/tax";
import { tagsOf } from "./tags";
import { countNewShipment, getLoyalty, type LoyaltyResult } from "../loyalty/service";

export const shipmentInclude = {
  originBranch: { include: { city: { include: { country: true } } } },
  destBranch: { include: { city: { include: { country: true } } } },
  sender: true,
  receiver: true,
  boxes: { orderBy: { number: "asc" } },
  payments: { include: { paymentType: { select: { name: true, kind: true } } }, orderBy: { at: "asc" } },
  scans: { orderBy: { at: "asc" } },
  batch: { select: { id: true, code: true, flightNumber: true, status: true } },
  messages: {
    orderBy: { createdAt: "asc" },
    select: { id: true, kind: true, to: true, status: true, channel: true, createdAt: true, sentAt: true, error: true },
  },
  requests: { orderBy: { createdAt: "desc" } },
  damages: { orderBy: { createdAt: "desc" } },
  returnOf: { select: { id: true, code: true } },
  returnTrip: { select: { id: true, code: true, status: true } },
} satisfies Prisma.ShipmentInclude;

export type FullShipment = Prisma.ShipmentGetPayload<{ include: typeof shipmentInclude }>;

/** Tracking code with the city letters, like ADD-48213. */
export async function newCode(cityCode: string, tx: Prisma.TransactionClient = db) {
  for (let i = 0; i < 20; i++) {
    const code = `${cityCode}-${randomInt(10000, 99999)}`;
    if (!(await tx.shipment.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  for (let i = 0; i < 20; i++) {
    const code = `${cityCode}-${randomInt(100000, 999999)}`;
    if (!(await tx.shipment.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  throw new Error("Could not make a code");
}

/** Work out prices, money type and warnings. Used for saving and for changes. */
export async function priceShipment(
  input: Pick<ShipmentInput, "boxes" | "currency" | "payer">,
  fromCityId: string,
  toCityId: string,
  originCurrencies: string[],
  destCurrencies: string[],
) {
  const allowed = input.payer === "SENDER" ? originCurrencies : destCurrencies;
  if (!allowed.includes(input.currency))
    fail(
      400,
      `Please pick the money type of the ${input.payer === "SENDER" ? "sending" : "pickup"} country (${allowed.join(" or ")}).`,
    );
  const [prices, cats, settings] = await Promise.all([
    routePrices(fromCityId, toCityId),
    db.category.findMany(),
    getSettings(),
  ]);
  const catMap = Object.fromEntries(cats.map((c) => [c.id, c]));
  const warnings: string[] = [];
  const priced = input.boxes.map((b, i) => {
    const cat = catMap[b.categoryId];
    if (!cat || !cat.active) fail(400, `Box ${i + 1}: please pick a category.`, `boxes.${i}.categoryId`);
    const amount = prices[b.categoryId]?.[input.currency] ?? null;
    if (amount == null)
      fail(
        400,
        `Box ${i + 1}: there is no price for "${cat.name}" on this route in ${input.currency}. It must be added on the Prices page first.`,
      );
    if (cat.mode === "KG" && !b.weightKg)
      fail(400, `Box ${i + 1}: "${cat.name}" is priced per kg. Please type the weight.`, `boxes.${i}.weightKg`);
    const price = boxPrice({ categoryId: b.categoryId, mode: cat.mode, amount, weightKg: b.weightKg ?? null })!;
    if (b.weightKg && b.weightKg > settings.maxWeightKg)
      warnings.push(`Box ${i + 1} is ${b.weightKg} kg. This is over the max weight (${settings.maxWeightKg} kg).`);
    const hits = forbiddenHits(b.description, settings.forbiddenItems);
    if (hits.length) warnings.push(`Box ${i + 1} may be a forbidden item: ${hits.join(", ")}.`);
    return { ...b, price };
  });
  const subtotal = round2(priced.reduce((s, b) => s + b.price, 0));
  if (subtotal > MAX_MONEY) fail(400, "The price is too big. Please check the weight.");
  return { priced, subtotal, warnings };
}

async function loadBranch(id: string) {
  return db.branch.findUnique({ where: { id }, include: { city: { include: { country: true } } } });
}

export async function createShipment(user: CurrentUser, input: ShipmentInput) {
  const originId = user.allBranches && input.originBranchId ? input.originBranchId : user.branchId;
  if (!originId) fail(400, "Please pick the sending branch.");
  const [origin, dest] = await Promise.all([loadBranch(originId!), loadBranch(input.destBranchId)]);
  if (!origin) fail(400, "Sending branch not found.");
  if (!dest) fail(400, "Pickup branch not found.");
  const o = origin!,
    d = dest!;
  if (!o.active) fail(400, `${o.name} is turned off. It cannot save new items now.`);
  if (!d.active) fail(400, `${d.name} is turned off. Please pick another pickup branch.`);
  // A city or country that is turned off takes no new items either (sending or pickup).
  if (!o.city.active || !o.city.country.active)
    fail(400, `${o.city.name} is turned off. It cannot save new items now.`);
  if (!d.city.active || !d.city.country.active)
    fail(400, `${d.city.name} is turned off. Please pick another pickup city.`);
  if (o.cityId === d.cityId) fail(400, "The pickup branch is in the same city. We only send between cities.");

  const senderPhone = normalizePhone(input.sender.phone, o.city.country);
  if (!senderPhone)
    fail(
      400,
      `Sender phone is not right for ${o.city.country.name} (${o.city.country.phoneCode}, ${phoneSize(o.city.country)} numbers).`,
      "sender.phone",
    );
  const receiverPhone =
    normalizePhone(input.receiver.phone, d.city.country) ?? normalizePhone(input.receiver.phone, o.city.country);
  if (!receiverPhone)
    fail(
      400,
      `Receiver phone is not right for ${d.city.country.name} (${d.city.country.phoneCode}, ${phoneSize(d.city.country)} numbers).`,
      "receiver.phone",
    );

  const { priced, subtotal, warnings } = await priceShipment(
    input,
    o.cityId,
    d.cityId,
    o.city.country.currencies,
    d.city.country.currencies,
  );

  const tags = await tagsOf(input.boxes);

  let discount = round2(input.discount || 0);
  if (discount > 0) {
    if (!(await isOn("discounts"))) fail(400, "Discounts are turned off.");
    if (!can(user, "shipments.discount")) fail(403, "Only a branch manager can give a discount.");
    if (!input.discountReason || input.discountReason.length < 3)
      fail(400, "Please write the reason for the discount.", "discountReason");
    if (discount > subtotal) fail(400, "The discount cannot be more than the price.", "discount");
  } else discount = 0;

  if (input.payer === "SENDER") {
    // "Sender pays" takes money now, so it needs the "Take payments" permission.
    if (!can(user, "payments.take"))
      fail(403, 'You are not allowed to take money. Pick "Receiver pays", or ask a coworker who can take money.');
    if (!input.payment) fail(400, "Please pick how the sender pays.");
    await checkPaymentType(input.payment!.paymentTypeId, o.city.countryId, input.payment!.proofUrl);
  }

  const useSupplies = input.supplies?.length > 0 && (await isOn("supplies"));
  let supplyChanges: Awaited<ReturnType<typeof takeForShipment>> = [];
  let loyalty = null as LoyaltyResult | null;
  let total = 0;
  // Save the two customers first, each on its own (not inside the shipment transaction), one after the other in
  // the same order (by phone). Before, both were locked for the whole save: two shipments at the same moment
  // between the same two people (A sends to B, B sends to A) each locked one and waited for the other
  // (a "deadlock"), and busy customers made other saves wait too long (error 500).
  const people = [
    { phone: senderPhone!, name: input.sender.name },
    { phone: receiverPhone!, name: input.receiver.name },
  ];
  const saved = new Map<string, Awaited<ReturnType<typeof db.customer.upsert>>>();
  for (const p of [...people].sort((a, b) => (a.phone < b.phone ? -1 : a.phone > b.phone ? 1 : 0)))
    saved.set(p.phone, await db.customer.upsert({ where: { phone: p.phone }, create: p, update: { name: p.name } }));
  const sender = saved.get(senderPhone!)!,
    receiver = saved.get(receiverPhone!)!;
  // Everything the save needs from outside is read here, before the transaction. Inside it, only "tx" is used
  // (one database connection), so busy moments cannot use up all connections and wait for ever.
  const loyaltySettings = await getLoyalty();
  // TIN and VAT of the sending country, as they are now. The item keeps them.
  const taxes = (await getSettings()).tax;
  const { tin, vatNo } = taxOf(taxes, o.city.countryId);
  const vatPercent = vatPercentOf(taxes, o.city.countryId);
  let vat = 0;
  const shipment = await db.$transaction(async (tx) => {
    // Loyalty: count this shipment for the sender, and take the reward off when it is ready.
    loyalty = await countNewShipment(tx, user, sender.id, subtotal, input.loyalty, loyaltySettings);
    const loyaltyOff = loyalty?.loyaltyDiscount ?? 0;
    if (discount > round2(subtotal - loyaltyOff))
      fail(400, "The discount and the loyalty discount together cannot be more than the price.");
    ({ vat, total } = addVat(round2(subtotal - loyaltyOff - discount), vatPercent));
    if (input.expectTotal !== undefined && round2(input.expectTotal) !== total)
      fail(409, `The price is now ${total} ${input.currency}. Please check the new price and save again.`);
    const code = await newCode(o.city.code, tx);
    const s = await tx.shipment.create({
      data: {
        code,
        originBranchId: o.id,
        destBranchId: d.id,
        fromCityId: o.cityId,
        toCityId: d.cityId,
        senderId: sender.id,
        receiverId: receiver.id,
        senderName: input.sender.name,
        receiverName: input.receiver.name,
        payer: input.payer,
        currency: input.currency,
        subtotal,
        discount,
        discountReason: discount ? input.discountReason : null,
        ...(loyalty
          ? {
              loyaltyNo: loyalty.loyaltyNo,
              loyaltyLevel: loyalty.loyaltyLevel,
              loyaltyColor: loyalty.loyaltyColor,
              loyaltyPercent: loyalty.loyaltyPercent,
              loyaltyDiscount: loyalty.loyaltyDiscount,
              loyaltyUsed: loyalty.loyaltyUsed,
              loyaltyRemoved: loyalty.loyaltyRemoved,
              loyaltyRemovedBy: loyalty.loyaltyRemovedBy,
            }
          : {}),
        vatPercent,
        vat,
        tin: tin || null,
        vatNo: vatPercent ? vatNo || null : null,
        total,
        paid: input.payer === "SENDER" || total === 0, // nothing to pay (100% discount): not in the unpaid list
        note: input.note,
        warnings,
        createdById: user.id,
        boxes: {
          create: priced.map((b, i) => ({
            number: i + 1,
            categoryId: b.categoryId,
            ...tags[i],
            description: b.description,
            declaredValue: b.declaredValue ?? 0,
            weightKg: b.weightKg ?? null,
            price: b.price,
            photoUrl: b.photoUrl ?? null,
          })),
        },
      },
    });
    if (input.payer === "SENDER" && total > 0) {
      await recordPayment(tx, {
        shipmentId: s.id,
        branchId: o.id,
        timeZone: o.city.country.timeZone,
        user,
        amount: total,
        currency: input.currency,
        paymentTypeId: input.payment!.paymentTypeId,
        proofUrl: input.payment!.proofUrl,
      });
    }
    if (useSupplies) supplyChanges = await takeForShipment(tx, user, o.id, s.id, code, input.supplies);
    return s;
  });
  return { shipment, origin: o, dest: d, warnings, discount, supplyChanges, loyalty };
}

/** Can this shipment still be changed? Only before it leaves for the airport. */
export function isEditable(status: string) {
  return status === "SAVED" || status === "IN_BATCH";
}

/** Customers this person may see: people who sent or got an item at their branch. */
export function customerScope(user: CurrentUser): Prisma.CustomerWhereInput {
  if (user.allBranches) return {};
  const s = shipmentScope(user);
  return { OR: [{ sent: { some: s } }, { received: { some: s } }] };
}

export function shipmentScope(user: CurrentUser): Prisma.ShipmentWhereInput {
  if (user.allBranches) return {};
  const b = user.branchId ?? "__none__";
  return { OR: [{ originBranchId: b }, { destBranchId: b }] };
}

/** Show the names saved on the item (not the newest name of the customer). Old rows without a saved name use the customer name. */
export function itemNames<
  T extends {
    senderName?: string;
    receiverName?: string;
    sender?: { name: string } | null;
    receiver?: { name: string } | null;
  },
>(s: T): T {
  return {
    ...s,
    ...(s.sender ? { sender: { ...s.sender, name: s.senderName || s.sender.name } } : {}),
    ...(s.receiver ? { receiver: { ...s.receiver, name: s.receiverName || s.receiver.name } } : {}),
  };
}

export function publicShipment(s: FullShipment) {
  return {
    ...itemNames(s),
    subtotal: toNum(s.subtotal),
    discount: toNum(s.discount),
    loyaltyDiscount: toNum(s.loyaltyDiscount),
    vatPercent: toNum(s.vatPercent),
    vat: toNum(s.vat),
    total: toNum(s.total),
    paidAmount: round2(s.payments.reduce((t, p) => t + toNum(p.amount), 0)),
    boxes: s.boxes.map((b) => ({
      ...b,
      price: toNum(b.price),
      declaredValue: toNum(b.declaredValue),
      weightKg: b.weightKg == null ? null : toNum(b.weightKg),
    })),
    payments: s.payments.map((p) => ({ ...p, amount: toNum(p.amount) })),
    requests: s.requests.map((r) => ({ ...r, amount: r.amount == null ? null : toNum(r.amount) })),
    damages: s.damages.map((r) => ({ ...r, amount: r.amount == null ? null : toNum(r.amount) })),
  };
}

/** Find a shipment by id or by its code. */
export async function loadShipment(id: string) {
  return db.shipment.findFirst({ where: { OR: [{ id }, { code: id.toUpperCase() }] }, include: shipmentInclude });
}
