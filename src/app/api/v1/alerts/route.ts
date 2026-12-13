import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { alertWhere } from "@/lib/alerts";

export const GET = route({}, async ({ req, user }) => {
  const where = alertWhere(user);
  const onlyCount = query(req).get("count") === "1";
  const unread = await db.alert.count({ where: { AND: [where, { reads: { none: { userId: user.id } } }, { createdAt: { gt: new Date(Date.now() - 30 * 864e5) } }] } });
  if (onlyCount) return { unread };
  const alerts = await db.alert.findMany({ where, orderBy: { createdAt: "desc" }, take: 60, include: { reads: { where: { userId: user.id }, select: { at: true } } } });
  return { unread, alerts: alerts.map(({ reads, ...a }) => ({ ...a, read: reads.length > 0 })) };
});

// Mark all as read
export const POST = route({}, async ({ user }) => {
  const list = await db.alert.findMany({ where: { AND: [alertWhere(user), { reads: { none: { userId: user.id } } }] }, select: { id: true }, take: 1000 });
  if (list.length) await db.alertRead.createMany({ data: list.map((a) => ({ alertId: a.id, userId: user.id })), skipDuplicates: true });
  return { ok: true };
});
