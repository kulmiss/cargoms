import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, query, fail } from "@/lib/api";
import { pageArgs } from "@/lib/paging";
import { db } from "@/lib/db";
import { itemNames } from "@/modules/shipments/service";
import { rowsWithItem } from "@/modules/shipments/find";
import { can, canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { emailRefund } from "@/modules/email/alerts";
import { addAlert } from "@/lib/alerts";
import { toNum, round2 } from "@/lib/money";

// Refunds and returns: the branch asks, the owner says yes or no.
export const GET = route({ perm: ["requests.decide", "requests.ask"], feature: "requests" }, async ({ req, user }) => {
  const q = query(req);
  const where: Prisma.OwnerRequestWhereInput = {};
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  const id = q.get("id"); // one question, from an alert
  if (id) where.id = id;
  const st = q.get("status");
  if (st) where.status = st as never;
  // Pages: the refunds screen asks for one page at a time. Other screens get the 200 newest, as before.
  const pg = pageArgs<Prisma.OwnerRequestOrderByWithRelationInput>(q, {
    code: (d) => ({ shipment: { code: d } }),
    type: (d) => ({ type: d }),
    amount: (d) => ({ amount: d }),
    when: (d) => ({ createdAt: d }),
    answer: (d) => ({ status: d }),
  });
  const type = q.get("type");
  if (type) where.type = type as never;
  const s = q.get("q")?.trim();
  if (s) {
    const branchIds = (
      await db.branch.findMany({ where: { name: { contains: s, mode: "insensitive" } }, select: { id: true } })
    ).map((b) => b.id);
    where.OR = [
      { reason: { contains: s, mode: "insensitive" } },
      { askedByName: { contains: s, mode: "insensitive" } },
      ...(branchIds.length ? [{ branchId: { in: branchIds } }] : []),
      await rowsWithItem(s, "requests"),
    ];
  }
  const [rows, total] = await Promise.all([
    db.ownerRequest.findMany({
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
            total: true,
            status: true,
            returnOfId: true, // a trip back cannot be returned again (the answer screen hides "Return it")
            senderName: true,
            receiverName: true,
            sender: { select: { name: true, phone: true } },
            receiver: { select: { name: true, phone: true } },
          },
        },
      },
    }),
    pg.paged ? db.ownerRequest.count({ where }) : Promise.resolve(0),
  ]);
  const branches = Object.fromEntries(
    (await db.branch.findMany({ select: { id: true, name: true } })).map((b) => [b.id, b.name]),
  );
  return {
    requests: rows.map((r) => ({
      ...r,
      amount: r.amount == null ? null : toNum(r.amount),
      branchName: branches[r.branchId],
      shipment: { ...itemNames(r.shipment), total: toNum(r.shipment.total) },
    })),
    canDecide: can(user, "requests.decide"),
    ...(pg.paged ? { total, page: pg.page } : {}),
  };
});

const Schema = z.object({
  type: z.enum(["REFUND", "RETURN"]),
  shipmentId: z.string(),
  reason: z.string().trim().min(3, "Please write the reason.").max(500, "The reason is too long (500 letters max)."),
});

const FINISHED: string[] = ["PICKED_UP", "CANCELLED", "RETURNED"];

export const POST = route({ perm: "requests.ask", feature: "requests", once: true }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const s = await db.shipment.findUnique({ where: { id: d.shipmentId }, include: { payments: true } });
  if (!s || !(canSeeBranch(user, s.originBranchId) || canSeeBranch(user, s.destBranchId)))
    fail(404, "Shipment not found.");
  if (FINISHED.includes(s!.status))
    fail(400, "This item is picked up, cancelled or returned. You cannot ask about it now.");
  if (d.type === "RETURN" && s!.returnOfId)
    fail(400, "This item is already on its trip back to the sender. You cannot return it again.");
  if (d.type === "RETURN" && s!.decision === "RETURN")
    fail(400, "The answer was already yes. This item goes back when it arrives.");
  const paid = round2(s!.payments.reduce((t, p) => t + toNum(p.amount), 0));
  if (d.type === "REFUND" && paid <= 0) fail(400, "Nothing was paid, so there is nothing to give back.");
  const branchId = user.branchId ?? s!.originBranchId;
  const r = await db.$transaction(async (tx) => {
    // Lock the item, then look: two workers who ask at the same moment make one question, not two.
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${s!.id} FOR UPDATE`;
    // A coworker may have finished the item a moment ago. Then nobody could answer this question.
    const now = await tx.shipment.findUniqueOrThrow({
      where: { id: s!.id },
      select: { status: true, decision: true },
    });
    if (FINISHED.includes(now.status) || (d.type === "RETURN" && now.decision === "RETURN"))
      fail(409, "This item was just changed by someone else. Please open it again.");
    if (await tx.ownerRequest.findFirst({ where: { shipmentId: s!.id, type: d.type, status: "WAITING" } }))
      fail(400, "There is already a question waiting for an answer about this.");
    return tx.ownerRequest.create({
      data: {
        type: d.type,
        shipmentId: s!.id,
        branchId,
        reason: d.reason,
        amount: d.type === "REFUND" ? paid : null,
        askedById: user.id,
        askedByName: user.name,
      },
    });
  });
  await logActivity({
    user,
    action: `request.${d.type.toLowerCase()}`,
    entity: "shipment",
    entityId: s!.id,
    summary: `Asked for ${d.type === "REFUND" ? "a refund" : "a return"} on ${s!.code}: ${d.reason}`,
    branchId,
  });
  await addAlert({
    type: "request",
    level: "warn",
    title: `${d.type === "REFUND" ? "Refund" : "Return"} asked: ${s!.code}`,
    body: d.reason,
    link: `/requests?answer=${r.id}`,
    permission: "requests.decide",
  });
  if (d.type === "REFUND") emailRefund(r.id);
  return { request: r };
});
