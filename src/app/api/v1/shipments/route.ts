import { ShipmentStatus, type Prisma } from "@prisma/client";
import { route, body, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { cleanPhone } from "@/lib/phone";
import { toNum } from "@/lib/money";
import { ShipmentSchema } from "@/modules/shipments/schema";
import { createShipment, shipmentScope } from "@/modules/shipments/service";
import { notifySaved } from "@/modules/messages/notify";
import { boxCounts } from "@/modules/shipments/counts";
import { forgetSessions } from "@/lib/auth";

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
  if (status === "OPEN") and.push({ status: { in: ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED", "READY"] } });
  else if (status === "LATE") and.push({ lateAlertAt: { not: null }, status: { in: ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED"] } });
  else if (status === "NOT_PICKED_UP") and.push({ notPickedUpAt: { not: null }, status: "READY" });
  else if (status && SHIPMENT_STATUSES.includes(status)) and.push({ status: status as never });
  else if (status) fail(400, "Unknown status.");
  if (q.get("unpaid") === "1") and.push({ paid: false, status: { notIn: ["CANCELLED", "RETURNED"] } });
  if (q.get("archived") !== "1" && !q.get("q")) and.push({ archived: false });
  const from = q.get("from"), to = q.get("to");
  if (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) fail(400, "Bad date.");
  if (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) fail(400, "Bad date.");
  if (from) and.push({ createdAt: { gte: new Date(from) } });
  if (to) and.push({ createdAt: { lte: new Date(to + "T23:59:59Z") } });
  const s = q.get("q")?.trim();
  if (s) {
    const digits = cleanPhone(s).replace("+", "");
    const isPhone = digits.length >= 4 && /^[\d\s+-]+$/.test(s);
    and.push({
      OR: [
        { code: { contains: s.toUpperCase() } },
        ...(isPhone ? [{ sender: { phone: { contains: digits } } }, { receiver: { phone: { contains: digits } } }] : [{ sender: { name: { contains: s, mode: "insensitive" as const } } }, { receiver: { name: { contains: s, mode: "insensitive" as const } } }]),
      ],
    });
  }
  const page = Math.max(1, Math.floor(Number(q.get("page"))) || 1);
  const take = Math.min(100, Math.max(1, Math.floor(Number(q.get("take"))) || 50));
  const where = { AND: and };
  // Sort: ?sort=code|createdAt|total|status|sender|receiver&order=asc|desc (newest first if not given).
  const order: Prisma.SortOrder = q.get("order") === "asc" ? "asc" : "desc";
  const SORTS: Record<string, Prisma.ShipmentOrderByWithRelationInput> = {
    code: { code: order }, createdAt: { createdAt: order }, total: { total: order }, status: { status: order },
    sender: { sender: { name: order } }, receiver: { receiver: { name: order } },
  };
  const sortBy = q.get("sort");
  if (sortBy && !SORTS[sortBy]) fail(400, "Unknown sort.");
  const [rows, total] = await Promise.all([
    db.shipment.findMany({
      where,
      orderBy: sortBy ? [SORTS[sortBy], { createdAt: "desc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * take,
      take,
      select: {
        id: true, code: true, status: true, payer: true, currency: true, total: true, paid: true, createdAt: true, readyAt: true, notPickedUpAt: true, lateAlertAt: true, warnings: true,
        originBranch: { select: { id: true, name: true, city: { select: { code: true, name: true } } } },
        destBranch: { select: { id: true, name: true, city: { select: { code: true, name: true } } } },
        sender: { select: { name: true, phone: true } },
        receiver: { select: { name: true, phone: true } },
        batch: { select: { id: true, code: true } },
      },
    }),
    db.shipment.count({ where }),
  ]);
  const boxes = await boxCounts(rows.map((r) => r.id));
  return { shipments: rows.map((r) => ({ ...r, total: toNum(r.total), _count: { boxes: boxes[r.id] ?? 0 } })), total, page, pages: Math.ceil(total / take) };
});

export const POST = route({ perm: "shipments.create" }, async ({ req, user }) => {
  const input = await body(req, ShipmentSchema);
  const { shipment, origin, dest, warnings, discount } = await createShipment(user, input);
  await logActivity({
    user,
    action: "shipment.create",
    entity: "shipment",
    entityId: shipment.id,
    summary: `Saved ${shipment.code}: ${origin.name} → ${dest.name}, ${input.boxes.length} box(es), ${toNum(shipment.total)} ${shipment.currency}${discount ? ` (discount ${discount}: ${input.discountReason})` : ""}`,
    after: { code: shipment.code, total: toNum(shipment.total), currency: shipment.currency, payer: shipment.payer, discount, warnings },
    branchId: origin.id,
  });
  if (discount > 0) await logActivity({ user, action: "shipment.discount", entity: "shipment", entityId: shipment.id, summary: `Discount ${discount} ${shipment.currency} on ${shipment.code}: ${input.discountReason}`, after: { discount, subtotal: toNum(shipment.subtotal) }, branchId: origin.id });
  // Remember the last city and branch this worker picked.
  await db.user.update({ where: { id: user.id }, data: { prefs: { ...user.prefs, lastDestCityId: dest.cityId, lastDestBranchId: dest.id } as never } });
  forgetSessions(user.id);
  void notifySaved(shipment.id).catch((e) => console.error("notify", e));
  return { shipment: { id: shipment.id, code: shipment.code }, warnings };
});
