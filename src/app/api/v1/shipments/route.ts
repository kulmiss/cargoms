import { ShipmentStatus, type Prisma } from "@prisma/client";
import { route, body, query, fail, dayParam } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { searchDigits } from "@/lib/phone";
import { codeSearch } from "@/modules/scan/parse";
import { toNum } from "@/lib/money";
import { ShipmentSchema } from "@/modules/shipments/schema";
import { createShipment, shipmentScope, itemNames } from "@/modules/shipments/service";
import { notifySaved } from "@/modules/messages/notify";
import { boxCounts } from "@/modules/shipments/counts";
import { savePrefs } from "@/lib/auth";
import { alertLow } from "@/modules/supplies/service";
import { many } from "@/lib/plural";

const SHIPMENT_STATUSES: string[] = Object.values(ShipmentStatus);

export const GET = route({ perm: "shipments.view" }, async ({ req, user }) => {
  const q = query(req);
  const and: Prisma.ShipmentWhereInput[] = [shipmentScope(user)];
  const dir = q.get("dir"); // out = sent from my branch, in = coming to my branch
  const branchId = q.get("branchId") || (user.allBranches ? null : user.branchId);
  if (branchId && dir === "out") and.push({ originBranchId: branchId });
  else if (branchId && dir === "in") and.push({ destBranchId: branchId });
  else if (branchId && user.allBranches) and.push({ OR: [{ originBranchId: branchId }, { destBranchId: branchId }] });
  const status = q.get("status");
  if (status === "OPEN")
    and.push({ status: { in: ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED", "READY"] } });
  else if (status === "LATE")
    and.push({ lateAlertAt: { not: null }, status: { in: ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED"] } });
  else if (status === "NOT_PICKED_UP") and.push({ notPickedUpAt: { not: null }, status: "READY" });
  else if (status && SHIPMENT_STATUSES.includes(status)) and.push({ status: status as never });
  else if (status) fail(400, "Unknown status.");
  if (q.get("unpaid") === "1") and.push({ paid: false, status: { notIn: ["CANCELLED", "RETURNED"] } });
  if (q.get("archived") !== "1" && !q.get("q")) and.push({ archived: false });
  const from = q.get("from"),
    to = q.get("to");
  if (from) and.push({ createdAt: { gte: dayParam(from, false, user.timeZone) } });
  if (to) and.push({ createdAt: { lte: dayParam(to, true, user.timeZone) } });
  const s = q.get("q")?.trim();
  if (s) {
    const digits = searchDigits(s);
    const isPhone = digits.length >= 4 && /^[\d\s+-]+$/.test(s);
    let byPerson: Prisma.ShipmentWhereInput[];
    if (isPhone) {
      // Phones live on the customer. Speed: find the people first (small table, indexed), then their items by index.
      // If very many people match, use the slow way (always right).
      const LIMIT = 2000;
      const person: Prisma.CustomerWhereInput = { phone: { contains: digits } };
      const people = (await db.customer.findMany({ where: person, select: { id: true }, take: LIMIT + 1 })).map(
        (c) => c.id,
      );
      byPerson =
        people.length > LIMIT
          ? [{ sender: person }, { receiver: person }]
          : people.length
            ? [{ senderId: { in: people } }, { receiverId: { in: people } }]
            : [];
    } else {
      // Names: the names saved on each item (indexed for search).
      byPerson = [
        { senderName: { contains: s, mode: "insensitive" } },
        { receiverName: { contains: s, mode: "insensitive" } },
      ];
    }
    and.push({ OR: [{ code: { contains: codeSearch(s) } }, ...byPerson] });
  }
  const page = Math.min(1_000_000, Math.max(1, Math.floor(Number(q.get("page"))) || 1)); // a giant page number must not crash
  const take = Math.min(100, Math.max(1, Math.floor(Number(q.get("take"))) || 50));
  const where = { AND: and };
  // Sort: ?sort=code|createdAt|total|status|sender|receiver&order=asc|desc (newest first if not given).
  const order: Prisma.SortOrder = q.get("order") === "asc" ? "asc" : "desc";
  const SORTS: Record<string, Prisma.ShipmentOrderByWithRelationInput> = {
    code: { code: order },
    createdAt: { createdAt: order },
    total: { total: order },
    status: { status: order },
    sender: { senderName: order },
    receiver: { receiverName: order },
  };
  const sortBy = q.get("sort");
  if (sortBy && !Object.hasOwn(SORTS, sortBy)) fail(400, "Unknown sort.");
  const [rows, total] = await Promise.all([
    db.shipment.findMany({
      where,
      orderBy: sortBy ? [SORTS[sortBy], { createdAt: "desc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * take,
      take,
      select: {
        id: true,
        code: true,
        status: true,
        payer: true,
        currency: true,
        total: true,
        paid: true,
        createdAt: true,
        readyAt: true,
        notPickedUpAt: true,
        lateAlertAt: true,
        normalEndAt: true,
        cancelReason: true,
        warnings: true,
        originBranch: { select: { id: true, name: true, city: { select: { code: true, name: true } } } },
        destBranch: { select: { id: true, name: true, city: { select: { code: true, name: true } } } },
        senderName: true,
        receiverName: true,
        sender: { select: { name: true, phone: true } },
        receiver: { select: { name: true, phone: true } },
        batch: { select: { id: true, code: true } },
      },
    }),
    db.shipment.count({ where }),
  ]);
  const boxes = await boxCounts(rows.map((r) => r.id));
  return {
    shipments: rows.map((r) => ({ ...itemNames(r), total: toNum(r.total), _count: { boxes: boxes[r.id] ?? 0 } })),
    total,
    page,
    pages: Math.ceil(total / take),
  };
});

export const POST = route({ perm: "shipments.create", once: true }, async ({ req, user }) => {
  const input = await body(req, ShipmentSchema);
  const { shipment, origin, dest, warnings, discount, supplyChanges, loyalty } = await createShipment(user, input);
  const lp = loyalty?.loyaltyUsed ? ` (loyalty ${loyalty.loyaltyPercent}% off: ${loyalty.loyaltyDiscount})` : "";
  await logActivity({
    user,
    action: "shipment.create",
    entity: "shipment",
    entityId: shipment.id,
    summary: `Saved ${shipment.code}: ${origin.name} → ${dest.name}, ${many(input.boxes.length, "box", "boxes")}, ${toNum(shipment.total)} ${shipment.currency}${lp}${discount ? ` (discount ${discount}: ${input.discountReason})` : ""}`,
    after: {
      code: shipment.code,
      ...(toNum(shipment.vat) ? { vat: toNum(shipment.vat), vatPercent: toNum(shipment.vatPercent) } : {}),
      total: toNum(shipment.total),
      currency: shipment.currency,
      payer: shipment.payer,
      discount,
      warnings,
      ...(loyalty
        ? {
            loyaltyNo: loyalty.loyaltyNo,
            loyaltyPercent: loyalty.loyaltyPercent,
            loyaltyDiscount: loyalty.loyaltyDiscount,
          }
        : {}),
    },
    branchId: origin.id,
  });
  if (discount > 0)
    await logActivity({
      user,
      action: "shipment.discount",
      entity: "shipment",
      entityId: shipment.id,
      summary: `Discount ${discount} ${shipment.currency} on ${shipment.code}: ${input.discountReason}`,
      after: { discount, subtotal: toNum(shipment.subtotal) },
      branchId: origin.id,
    });
  if (loyalty?.loyaltyRemoved)
    await logActivity({
      user,
      action: "loyalty.remove",
      entity: "shipment",
      entityId: shipment.id,
      summary: `Removed the ${loyalty.readyPercent}% loyalty discount on ${shipment.code} (shipment ${loyalty.loyaltyNo} of this sender): ${loyalty.loyaltyRemoved}. It moves to the next shipment.`,
      after: { loyaltyNo: loyalty.loyaltyNo, percent: loyalty.readyPercent, reason: loyalty.loyaltyRemoved },
      branchId: origin.id,
    });
  await alertLow(supplyChanges);
  // Remember the last city and branch this worker picked, and the supplies used (the form fills them in next time).
  // Speed: only when something is new. Each save of choices also makes the next click read this login from the
  // database again, and most items of one counter go to the same few places.
  const choices = {
    lastDestCityId: dest.cityId,
    lastDestBranchId: dest.id,
    ...(supplyChanges.length ? { lastSupplies: input.supplies } : {}),
  };
  if (Object.entries(choices).some(([k, v]) => JSON.stringify(v) !== JSON.stringify(user.prefs[k])))
    await savePrefs(user.id, choices);
  void notifySaved(shipment.id).catch((e) => console.error("notify", e));
  return {
    shipment: { id: shipment.id, code: shipment.code },
    warnings,
    loyalty: loyalty
      ? {
          no: loyalty.loyaltyNo,
          percent: loyalty.loyaltyPercent,
          discount: loyalty.loyaltyDiscount,
          removed: !!loyalty.loyaltyRemoved,
        }
      : null,
  };
});
