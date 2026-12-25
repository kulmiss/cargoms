import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { addAlert } from "@/lib/alerts";
import { LinesSchema, loadItems, mergeLines, readLines } from "@/modules/supplies/service";

// A branch asks the OWNER for supplies (branches never ask each other).
export const GET = route({ perm: ["supplies.ask", "supplies.send"], feature: "supplies" }, async ({ req, user }) => {
  const q = query(req);
  const where: Prisma.SupplyAskWhereInput = {};
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  else if (q.get("branchId")) where.branchId = q.get("branchId")!;
  const st = q.get("status");
  if (st) where.status = st;
  const rows = await db.supplyAsk.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 300 });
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
    asks: rows.map((r) => ({
      ...r,
      branchName: bn[r.branchId] ?? "",
      lines: readLines(r.lines).map((l) => ({ ...l, name: it[l.itemId]?.name ?? "?", unit: it[l.itemId]?.unit ?? "" })),
    })),
    canAnswer: can(user, "supplies.send"),
  };
});

const Schema = z.object({
  lines: LinesSchema.min(1, "Please add at least one supply."),
  note: z.string().trim().max(500, "The note is too long (500 letters max).").default(""),
});

export const POST = route({ perm: "supplies.ask", feature: "supplies", once: true }, async ({ req, user }) => {
  const d = await body(req, Schema);
  if (!user.branchId) fail(400, "You have no branch. Only a branch can ask for supplies.");
  const lines = mergeLines(d.lines);
  await loadItems(lines.map((l) => l.itemId));
  const ask = await db.supplyAsk.create({
    data: { branchId: user.branchId!, lines, note: d.note, askedById: user.id, askedByName: user.name },
  });
  await logActivity({
    user,
    action: "supply.ask",
    entity: "supply_ask",
    entityId: ask.id,
    summary: `${user.branchName} asked for supplies`,
    after: { lines, note: d.note },
    branchId: user.branchId,
  });
  await addAlert({
    type: "supply_ask",
    level: "info",
    title: `${user.branchName} asks for supplies`,
    body: d.note,
    link: "/supplies?tab=asks",
    branchId: null,
    permission: "supplies.send",
  });
  return { ask };
});
