import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { addAlert } from "@/lib/alerts";
import { LinesSchema, changeCount, loadItems, mergeLines, readLines } from "@/modules/supplies/service";
import { many } from "@/lib/plural";

// Supplies the owner sent to branches. A one-branch worker sees only their own branch.
export const GET = route({ perm: "supplies.view", feature: "supplies" }, async ({ req, user }) => {
  const q = query(req);
  const where: Prisma.SupplySendWhereInput = {};
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  else if (q.get("branchId")) where.branchId = q.get("branchId")!;
  const st = q.get("status");
  if (st) where.status = st;
  const rows = await db.supplySend.findMany({ where, orderBy: [{ sentAt: "desc" }, { id: "asc" }], take: 300 });
  const [branches, items] = await Promise.all([
    db.branch.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.branchId))] } },
      select: { id: true, name: true },
    }),
    db.supplyItem.findMany({ select: { id: true, name: true, unit: true } }),
  ]);
  const bn = Object.fromEntries(branches.map((b) => [b.id, b.name]));
  const it = Object.fromEntries(items.map((i) => [i.id, i]));
  return {
    sends: rows.map((r) => ({
      ...r,
      branchName: bn[r.branchId] ?? "",
      lines: readLines(r.lines).map((l) => ({ ...l, name: it[l.itemId]?.name ?? "?", unit: it[l.itemId]?.unit ?? "" })),
    })),
    canSend: can(user, "supplies.send"),
  };
});

const Schema = z.object({
  branchId: z.string().min(1, "Please pick the branch."),
  lines: LinesSchema.min(1, "Please add at least one supply."),
  note: z.string().trim().max(500, "The note is too long (500 letters max).").default(""),
  askId: z.string().optional(), // when this answers a branch's ask
});

// The owner sends supplies to a branch. The branch count goes up at once.
export const POST = route({ perm: "supplies.send", feature: "supplies", once: true }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const branch = await db.branch.findUnique({ where: { id: d.branchId }, select: { id: true, name: true } });
  if (!branch) fail(404, "Branch not found.");
  const lines = mergeLines(d.lines);
  await loadItems(lines.map((l) => l.itemId));
  const send = await db.$transaction(async (tx) => {
    if (d.askId) {
      // Only one answer counts (two clicks must not send twice).
      const won = await tx.supplyAsk.updateMany({
        where: { id: d.askId, status: "WAITING", branchId: d.branchId },
        data: { status: "SENT", answeredBy: user.name, answeredAt: new Date(), answerNote: d.note },
      });
      if (!won.count) fail(409, "This ask was already answered. Please open the list again.");
    }
    const now = new Date();
    const s = await tx.supplySend.create({
      data: {
        branchId: d.branchId,
        status: "GOT",
        lines,
        note: d.note,
        askId: d.askId ?? null,
        sentById: user.id,
        sentByName: user.name,
        gotAt: now,
      },
    });
    if (d.askId) await tx.supplyAsk.update({ where: { id: d.askId }, data: { sendId: s.id } });
    for (const l of lines)
      await changeCount(tx, {
        itemId: l.itemId,
        branchId: d.branchId,
        kind: "GOT",
        qty: l.qty,
        reason: d.note || "Supplies sent to the branch",
        sendId: s.id,
        user,
      });
    return s;
  });
  await logActivity({
    user,
    action: "supply.send",
    entity: "supply_send",
    entityId: send.id,
    summary: `Sent supplies to ${branch!.name}: ${many(lines.length, "kind")}`,
    after: { lines, note: d.note },
    branchId: d.branchId,
  });
  await addAlert({
    type: "supply_send",
    level: "info",
    title: "Supplies were sent to your branch",
    body: 'Your count went up. If the number is wrong, press "Count again".',
    link: "/supplies",
    branchId: d.branchId,
    permission: "supplies.change",
  });
  return { send };
});
