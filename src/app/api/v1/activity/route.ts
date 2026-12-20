import type { Prisma } from "@prisma/client";
import { route, query, fail, dayParam } from "@/lib/api";
import { pageArgs } from "@/lib/paging";
import { db } from "@/lib/db";

// Activity Log: read only. Owner and super admin see all; branch managers their branch.
export const GET = route({ perm: "activity.view", feature: "activity" }, async ({ req, user }) => {
  const q = query(req);
  const where: Prisma.ActivityLogWhereInput = {};
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  else if (q.get("branchId")) where.branchId = q.get("branchId")!;
  if (q.get("userId")) where.userId = q.get("userId")!;
  if (q.get("action")) where.action = { startsWith: q.get("action")! };
  if (q.get("entityId")) where.entityId = q.get("entityId")!;
  const from = q.get("from"),
    to = q.get("to");
  if (from || to)
    where.at = {
      ...(from ? { gte: dayParam(from, false, user.timeZone) } : {}),
      ...(to ? { lte: dayParam(to, true, user.timeZone) } : {}),
    };
  const s = q.get("q")?.trim();
  if (s)
    where.OR = [
      { summary: { contains: s, mode: "insensitive" } },
      { userName: { contains: s, mode: "insensitive" } },
      { entityId: s },
    ];
  // Pages: the Activity Log screen asks for one page at a time (Next and Previous).
  const pg = pageArgs<Prisma.ActivityLogOrderByWithRelationInput>(q, {
    at: (d) => ({ id: d }),
    action: (d) => ({ action: d }),
    who: (d) => ({ userName: d }),
  });
  if (pg.paged) {
    const [rows, total] = await Promise.all([
      db.activityLog.findMany({
        where,
        orderBy: pg.sort ? [pg.sort, { id: "desc" }] : { id: "desc" },
        skip: pg.skip,
        take: pg.take,
      }),
      db.activityLog.count({ where }),
    ]);
    return { items: rows.map((r) => ({ ...r, id: String(r.id) })), total, page: pg.page };
  }
  // Older way (still works): ?cursor=<id> gives the next 50.
  const cursor = q.get("cursor");
  if (cursor && !/^\d{1,18}$/.test(cursor)) fail(400, "Bad page link. Please open the list again.");
  const rows = await db.activityLog.findMany({
    where: { ...where, ...(cursor ? { id: { lt: BigInt(cursor) } } : {}) },
    orderBy: { id: "desc" },
    take: 51,
  });
  const more = rows.length > 50;
  const items = rows.slice(0, 50).map((r) => ({ ...r, id: String(r.id) }));
  return { items, next: more ? items[items.length - 1].id : null };
});
