import type { Prisma } from "@prisma/client";
import { route, query } from "@/lib/api";
import { pageArgs } from "@/lib/paging";
import { db } from "@/lib/db";
import { alertWhere } from "@/lib/alerts";

export const GET = route({}, async ({ req, user }) => {
  const where = alertWhere(user);
  const onlyCount = query(req).get("count") === "1";
  const since = new Date(Date.now() - 30 * 864e5);
  const unread = await db.alert.count({
    where: {
      AND: [
        where,
        { createdAt: { gt: since } },
        // Speed: an alert is read after it is made, so only what this person read in the same 30 days is looked at
        // (not everything they ever read).
        { reads: { none: { userId: user.id, at: { gt: since } } } },
      ],
    },
    // Speed: every open screen asks this every 30 seconds. The bell shows "99+", so it stops counting at 100.
    ...(onlyCount ? { take: 100 } : {}),
  });
  if (onlyCount) return { unread };
  // Pages: the alerts screen asks for one page at a time. The bell gets the 60 newest, as before.
  const q = query(req);
  const pg = pageArgs<Prisma.AlertOrderByWithRelationInput>(q, {
    title: (d) => ({ title: d }),
    when: (d) => ({ createdAt: d }),
  });
  const and: Prisma.AlertWhereInput[] = [where];
  const level = q.get("level");
  if (level) and.push({ level });
  if (q.get("unread") === "1") and.push({ reads: { none: { userId: user.id } } });
  const s = q.get("q")?.trim();
  if (s)
    and.push({ OR: [{ title: { contains: s, mode: "insensitive" } }, { body: { contains: s, mode: "insensitive" } }] });
  const all = { AND: and };
  const [alerts, total] = await Promise.all([
    db.alert.findMany({
      where: all,
      orderBy: pg.sort ? [pg.sort, { createdAt: "desc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip: pg.paged ? pg.skip : 0,
      take: pg.paged ? pg.take : 60,
      include: { reads: { where: { userId: user.id }, select: { at: true } } },
    }),
    pg.paged ? db.alert.count({ where: all }) : Promise.resolve(0),
  ]);
  return {
    unread,
    alerts: alerts.map(({ reads, ...a }) => ({ ...a, read: reads.length > 0 })),
    ...(pg.paged ? { total, page: pg.page } : {}),
  };
});

// Mark all as read
export const POST = route({}, async ({ user }) => {
  // 1,000 at a time, until all are read. Before, it stopped after 1,000, and the bell still showed a number.
  const TAKE = 1000;
  const until = new Date(); // new alerts that come now are not read yet
  for (;;) {
    const list = await db.alert.findMany({
      where: { AND: [alertWhere(user), { createdAt: { lte: until }, reads: { none: { userId: user.id } } }] },
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: TAKE,
    });
    if (list.length)
      await db.alertRead.createMany({
        data: list.map((a) => ({ alertId: a.id, userId: user.id })),
        skipDuplicates: true,
      });
    if (list.length < TAKE) return { ok: true };
  }
});
