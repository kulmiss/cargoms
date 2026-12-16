import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { searchDigits } from "@/lib/phone";
import { customerScope, shipmentScope } from "@/modules/shipments/service";
import { customerShipmentCounts } from "@/modules/shipments/counts";

export const GET = route({ perm: "customers.view", feature: "customers" }, async ({ req, user }) => {
  const q = (query(req).get("q") ?? "").trim();
  const digits = searchDigits(q);
  const where = q ? (digits.length >= 3 && /^[\d\s+-]+$/.test(q) ? { phone: { contains: digits } } : { name: { contains: q, mode: "insensitive" as const } }) : {};
  const scoped = { AND: [where, customerScope(user)] };
  const [customers, total] = await Promise.all([
    db.customer.findMany({ where: scoped, orderBy: { updatedAt: "desc" }, take: 100 }),
    db.customer.count({ where: scoped }),
  ]);
  // Count only the items of this person's branch (owner: all branches).
  const counts = await customerShipmentCounts(customers.map((c) => c.id), shipmentScope(user));
  return { customers: customers.map((c) => ({ ...c, _count: counts[c.id] })), total };
});
