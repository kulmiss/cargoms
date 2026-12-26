import type { Prisma } from "@prisma/client";
import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { toNum } from "@/lib/money";
import { searchDigits } from "@/lib/phone";
import { codeSearch } from "@/modules/scan/parse";

export const GET = route({ perm: "messages.view", feature: "messages" }, async ({ req, user }) => {
  const q = query(req);
  // Password reset codes are secret: they never show here, whatever filter is asked for.
  const where: Prisma.MessageLogWhereInput = {};
  const and: Prisma.MessageLogWhereInput[] = [{ kind: { not: "RESET_CODE" } }];
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  if (q.get("status")) where.status = q.get("status")!;
  if (q.get("kind")) and.push({ kind: q.get("kind")! });
  const s = q.get("q")?.trim();
  if (s) {
    // Speed: find the items by code first (small, indexed), instead of joining every message to its item.
    const codes = await db.shipment.findMany({
      where: { code: { contains: codeSearch(s) } },
      select: { id: true },
      take: 500,
    });
    const digits = searchDigits(s);
    const found: Prisma.MessageLogWhereInput = {
      OR: [
        ...(digits.length >= 3 ? [{ to: { contains: digits } }] : []),
        { shipmentId: { in: codes.map((c) => c.id) } },
      ],
    };
    // Speed: find the messages first (indexed). With the newest-first order in the same search, the database read
    // every message one by one when few or none match. If very many match, that way is fast, so it is used then.
    const LIMIT = 2000;
    const ids = await db.messageLog.findMany({ where: found, select: { id: true }, take: LIMIT + 1 });
    and.push(ids.length > LIMIT ? found : { id: { in: ids.map((m) => m.id) } });
  }
  where.AND = and;
  const page = Math.min(1_000_000, Math.max(1, Math.floor(Number(q.get("page"))) || 1)); // a giant page number must not crash
  const take = Math.min(100, Math.max(1, Math.floor(Number(q.get("take"))) || 50));
  const [rows, total] = await Promise.all([
    db.messageLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * take,
      take,
      include: { shipment: { select: { id: true, code: true } } },
    }),
    db.messageLog.count({ where }),
  ]);
  return {
    messages: rows.map((m) => ({ ...m, cost: m.cost == null ? null : toNum(m.cost) })),
    total,
    pages: Math.ceil(total / take),
    page,
  };
});
