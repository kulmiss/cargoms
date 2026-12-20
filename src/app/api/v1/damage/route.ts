import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, query, fail, dayParam } from "@/lib/api";
import { pageArgs } from "@/lib/paging";
import { searchDigits } from "@/lib/phone";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { damageScope, damageItemSelect, mayReportDamage, DAMAGE_STEPS_CLOSED } from "@/modules/damage/service";
import { isOn } from "@/lib/features";
import { logActivity } from "@/lib/activity";
import { addAlert } from "@/lib/alerts";
import { isOurFile } from "@/lib/storage";
import { toNum } from "@/lib/money";
import { itemNames } from "@/modules/shipments/service";

// Damage reports: a worker sees damage on boxes and reports it with photos. The owner decides.

export const GET = route({ perm: ["damage.report", "damage.decide"], feature: "damage" }, async ({ req, user }) => {
  const q = query(req);
  const and: Prisma.DamageReportWhereInput[] = [damageScope(user)];
  const st = q.get("status");
  if (st === "WAITING" || st === "DONE") and.push({ status: st });
  else if (st) fail(400, "Unknown status.");
  const decision = q.get("decision");
  if (decision === "PAY" || decision === "FIX" || decision === "NOTHING") and.push({ decision });
  else if (decision) fail(400, "Unknown answer.");
  const branchId = q.get("branchId");
  if (branchId) and.push({ branchId });
  const from = q.get("from"),
    to = q.get("to");
  if (from) and.push({ createdAt: { gte: dayParam(from, false, user.timeZone) } });
  if (to) and.push({ createdAt: { lte: dayParam(to, true, user.timeZone) } });
  const s = q.get("q")?.trim();
  if (s) {
    const branchIds = (
      await db.branch.findMany({ where: { name: { contains: s, mode: "insensitive" } }, select: { id: true } })
    ).map((b) => b.id);
    const digits = searchDigits(s);
    // Phones live on the customer. Speed: find the people first (indexed), then their items.
    // If very many people match, use the slow way (always right). Same as the Shipments search.
    let byPhone: Prisma.DamageReportWhereInput[] = [];
    if (digits.length >= 3) {
      const LIMIT = 2000;
      const person: Prisma.CustomerWhereInput = { phone: { contains: digits } };
      const people = (await db.customer.findMany({ where: person, select: { id: true }, take: LIMIT + 1 })).map(
        (c) => c.id,
      );
      byPhone =
        people.length > LIMIT
          ? [{ shipment: { sender: person } }, { shipment: { receiver: person } }]
          : people.length
            ? [{ shipment: { OR: [{ senderId: { in: people } }, { receiverId: { in: people } }] } }]
            : [];
    }
    and.push({
      OR: [
        { shipment: { code: { contains: s.toUpperCase() } } },
        { note: { contains: s, mode: "insensitive" } },
        { reportedByName: { contains: s, mode: "insensitive" } },
        ...(branchIds.length ? [{ branchId: { in: branchIds } }] : []),
        { shipment: { senderName: { contains: s, mode: "insensitive" } } },
        { shipment: { receiverName: { contains: s, mode: "insensitive" } } },
        ...byPhone,
      ],
    });
  }
  const where: Prisma.DamageReportWhereInput = { AND: and };
  const pg = pageArgs<Prisma.DamageReportOrderByWithRelationInput>(q, {
    code: (d) => ({ shipment: { code: d } }),
    when: (d) => ({ createdAt: d }),
    answer: (d) => ({ status: d }),
  });
  const [rows, total, waiting] = await Promise.all([
    db.damageReport.findMany({
      where,
      orderBy: pg.sort ? [pg.sort, { createdAt: "desc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip: pg.paged ? pg.skip : 0,
      take: pg.paged ? pg.take : 200,
      include: {
        shipment: {
          select: {
            id: true,
            code: true,
            currency: true,
            status: true,
            senderName: true,
            receiverName: true,
            sender: { select: { name: true, phone: true } },
            receiver: { select: { name: true, phone: true } },
          },
        },
      },
    }),
    pg.paged ? db.damageReport.count({ where }) : Promise.resolve(0),
    db.damageReport.count({ where: { AND: [damageScope(user), { status: "WAITING" }] } }),
  ]);
  const branches = Object.fromEntries(
    (await db.branch.findMany({ select: { id: true, name: true } })).map((b) => [b.id, b.name]),
  );
  return {
    reports: rows.map((r) => ({
      ...r,
      amount: r.amount == null ? null : toNum(r.amount),
      branchName: branches[r.branchId],
      shipment: itemNames(r.shipment),
    })),
    canDecide: can(user, "damage.decide"),
    waiting,
    ...(pg.paged ? { total, page: pg.page } : {}),
  };
});

const Schema = z.object({
  shipmentId: z.string().min(1).max(100),
  boxNumbers: z.array(z.number().int().min(1).max(1000)).min(1, "Please choose the damaged box.").max(1000),
  note: z.string().trim().min(3, "Please write what is damaged.").max(500, "The text is too long (500 letters max)."),
  photos: z
    .array(
      z
        .string()
        .max(500)
        .refine((u) => isOurFile(u), "Bad photo. Please take the photo again."),
    )
    .min(1, "Please add at least 1 photo.")
    .max(4, "You can add 4 photos at most."),
});

// Workers with the "Report damaged items" right, and drivers (only items in their own batches).
export const POST = route({ perm: ["damage.report", "trips.drive"], feature: "damage" }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const s = await db.shipment.findUnique({ where: { id: d.shipmentId }, select: damageItemSelect });
  if (!s || !mayReportDamage(user, s, await isOn("drivers"))) fail(404, "Shipment not found.");
  const sh = s!;
  if (DAMAGE_STEPS_CLOSED.includes(sh.status))
    fail(400, "This item is picked up, cancelled or returned. You can report damage only before pick up.");
  const numbers = [...new Set(d.boxNumbers)].sort((a, b) => a - b);
  if (numbers.some((n) => !sh.boxes.some((b) => b.number === n))) fail(400, "This box is not in the shipment.");
  // The worker's own branch. A worker who sees all branches (owner) counts for the branch that has the item now.
  const branchId = user.branchId ?? (["ARRIVED", "READY"].includes(sh.status) ? sh.destBranchId : sh.originBranchId);
  const r = await db.damageReport.create({
    data: {
      shipmentId: sh.id,
      branchId,
      boxNumbers: numbers,
      note: d.note,
      photos: d.photos,
      step: sh.status,
      reportedById: user.id,
      reportedByName: user.name,
    },
  });
  const boxes = numbers.map((n) => `${sh.code}-${n}`).join(", ");
  await logActivity({
    user,
    action: "damage.report",
    entity: "shipment",
    entityId: sh.id,
    summary: `Reported damage on ${boxes}: ${d.note}`,
    branchId,
  });
  await addAlert({
    type: "damage",
    level: "warn",
    title: `Damage reported: ${sh.code}`,
    body: `Box ${boxes}. ${d.note}`,
    link: "/damage",
    permission: "damage.decide",
  });
  return { report: r };
});
