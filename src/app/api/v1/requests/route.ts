import { z } from "zod";
import { route, body, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { itemNames } from "@/modules/shipments/service";
import { can, canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { addAlert } from "@/lib/alerts";
import { toNum, round2 } from "@/lib/money";

// Refunds and returns: the branch asks, the owner says yes or no.
export const GET = route({ perm: ["requests.decide", "requests.ask"], feature: "requests" }, async ({ req, user }) => {
  const q = query(req);
  const where: any = {};
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  const st = q.get("status");
  if (st) where.status = st;
  const rows = await db.ownerRequest.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { shipment: { select: { id: true, code: true, currency: true, total: true, status: true, senderName: true, receiverName: true, sender: { select: { name: true, phone: true } }, receiver: { select: { name: true, phone: true } } } } } });
  const branches = Object.fromEntries((await db.branch.findMany({ select: { id: true, name: true } })).map((b) => [b.id, b.name]));
  return { requests: rows.map((r) => ({ ...r, amount: r.amount == null ? null : toNum(r.amount), branchName: branches[r.branchId], shipment: { ...itemNames(r.shipment), total: toNum(r.shipment.total) } })), canDecide: can(user, "requests.decide") };
});

const Schema = z.object({ type: z.enum(["REFUND", "RETURN"]), shipmentId: z.string(), reason: z.string().trim().min(3, "Please write the reason.").max(500, "The reason is too long (500 letters max).") });

export const POST = route({ perm: "requests.ask", feature: "requests" }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const s = await db.shipment.findUnique({ where: { id: d.shipmentId }, include: { payments: true } });
  if (!s || !(canSeeBranch(user, s.originBranchId) || canSeeBranch(user, s.destBranchId))) fail(404, "Shipment not found.");
  if (["PICKED_UP", "CANCELLED", "RETURNED"].includes(s!.status)) fail(400, "This item is picked up, cancelled or returned. You cannot ask the owner about it now.");
  if (await db.ownerRequest.findFirst({ where: { shipmentId: s!.id, type: d.type, status: "WAITING" } })) fail(400, "There is already a question waiting for the owner about this.");
  const paid = round2(s!.payments.reduce((t, p) => t + toNum(p.amount), 0));
  if (d.type === "REFUND" && paid <= 0) fail(400, "Nothing was paid, so there is nothing to give back.");
  const branchId = user.branchId ?? s!.originBranchId;
  const r = await db.ownerRequest.create({ data: { type: d.type, shipmentId: s!.id, branchId, reason: d.reason, amount: d.type === "REFUND" ? paid : null, askedById: user.id, askedByName: user.name } });
  await logActivity({ user, action: `request.${d.type.toLowerCase()}`, entity: "shipment", entityId: s!.id, summary: `Asked owner for ${d.type === "REFUND" ? "a refund" : "a return"} on ${s!.code}: ${d.reason}`, branchId });
  await addAlert({ type: "request", level: "warn", title: `${d.type === "REFUND" ? "Refund" : "Return"} asked: ${s!.code}`, body: d.reason, link: "/requests", permission: "requests.decide" });
  return { request: r };
});
