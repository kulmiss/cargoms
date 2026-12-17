import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { addAlert } from "@/lib/alerts";
import { LinesSchema, loadItems, mergeLines, readLines } from "@/modules/supplies/service";

// Supplies the owner gives to branches. A one-branch worker sees only their own branch.
export const GET = route({ perm: "supplies.view", feature: "supplies" }, async ({ req, user }) => {
  const q = query(req);
  const where: Prisma.SupplySendWhereInput = {};
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  else if (q.get("branchId")) where.branchId = q.get("branchId")!;
  const st = q.get("status");
  if (st) where.status = st;
  const rows = await db.supplySend.findMany({ where, orderBy: [{ sentAt: "desc" }, { id: "asc" }], take: 300 });
  const [branches, items] = await Promise.all([
    db.branch.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.branchId))] } }, select: { id: true, name: true } }),
    db.supplyItem.findMany({ select: { id: true, name: true, unit: true } }),
  ]);
  const bn = Object.fromEntries(branches.map((b) => [b.id, b.name]));
  const it = Object.fromEntries(items.map((i) => [i.id, i]));
  return {
    sends: rows.map((r) => ({ ...r, branchName: bn[r.branchId] ?? "", lines: readLines(r.lines).map((l) => ({ ...l, name: it[l.itemId]?.name ?? "?", unit: it[l.itemId]?.unit ?? "" })) })),
    canSend: can(user, "supplies.send"),
    canReceive: can(user, "supplies.receive"),
  };
});

const Schema = z.object({
  branchId: z.string().min(1, "Please pick the branch."),
  lines: LinesSchema.min(1, "Please add at least one supply."),
  note: z.string().trim().max(500, "The note is too long (500 letters max).").default(""),
  askId: z.string().optional(), // when this answers a branch's ask
});

// The owner gives supplies to a branch. The branch count goes up only when the branch says "we got them".
export const POST = route({ perm: "supplies.send", feature: "supplies" }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const branch = await db.branch.findUnique({ where: { id: d.branchId }, select: { id: true, name: true } });
  if (!branch) fail(404, "Branch not found.");
  const lines = mergeLines(d.lines);
  await loadItems(lines.map((l) => l.itemId));
  const send = await db.$transaction(async (tx) => {
    if (d.askId) {
      // Only one answer counts (two clicks must not send twice).
      const won = await tx.supplyAsk.updateMany({ where: { id: d.askId, status: "WAITING", branchId: d.branchId }, data: { status: "SENT", answeredBy: user.name, answeredAt: new Date(), answerNote: d.note } });
      if (!won.count) fail(409, "This ask was already answered. Please open the list again.");
    }
    const s = await tx.supplySend.create({ data: { branchId: d.branchId, lines, note: d.note, askId: d.askId ?? null, sentById: user.id, sentByName: user.name } });
    if (d.askId) await tx.supplyAsk.update({ where: { id: d.askId }, data: { sendId: s.id } });
    return s;
  });
  await logActivity({ user, action: "supply.send", entity: "supply_send", entityId: send.id, summary: `Gave supplies to ${branch!.name}: ${lines.length} kind(s)`, after: { lines, note: d.note }, branchId: d.branchId });
  await addAlert({ type: "supply_send", level: "info", title: "Supplies are on the way to your branch", body: "When they come, open Branch supplies and press \"We got them\".", link: "/supplies", branchId: d.branchId, permission: "supplies.receive" });
  return { send };
});
