import type { Prisma } from "@prisma/client";
import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { toNum } from "@/lib/money";

export const GET = route({ perm: "messages.view", feature: "messages" }, async ({ req, user }) => {
  const q = query(req);
  // Password reset codes are secret: they never show here, whatever filter is asked for.
  const where: Prisma.MessageLogWhereInput = {};
  const and: Prisma.MessageLogWhereInput[] = [{ kind: { not: "RESET_CODE" } }];
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  if (q.get("status")) where.status = q.get("status")!;
  if (q.get("kind")) and.push({ kind: q.get("kind")! });
  if (q.get("q")) where.OR = [{ to: { contains: q.get("q")!.replace(/\D/g, "") || "__" } }, { shipment: { code: { contains: q.get("q")!.toUpperCase() } } }];
  where.AND = and;
  const page = Math.max(1, Math.floor(Number(q.get("page"))) || 1);
  const take = Math.min(100, Math.max(1, Math.floor(Number(q.get("take"))) || 50));
  const [rows, total] = await Promise.all([
    db.messageLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * take, take, include: { shipment: { select: { id: true, code: true } } } }),
    db.messageLog.count({ where }),
  ]);
  return { messages: rows.map((m) => ({ ...m, cost: m.cost == null ? null : toNum(m.cost) })), total, pages: Math.ceil(total / take), page };
});
