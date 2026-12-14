import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { cleanPhone } from "@/lib/phone";
import { customerScope } from "@/modules/shipments/service";
import { customerShipmentCounts } from "@/modules/shipments/counts";

export const GET = route({ perm: "customers.view", feature: "customers" }, async ({ req, user }) => {
  const q = (query(req).get("q") ?? "").trim();
  const digits = cleanPhone(q).replace("+", "");
  const where = q ? (digits.length >= 3 && /^[\d\s+-]+$/.test(q) ? { phone: { contains: digits } } : { name: { contains: q, mode: "insensitive" as const } }) : {};
  const customers = await db.customer.findMany({ where: { AND: [where, customerScope(user)] }, orderBy: { updatedAt: "desc" }, take: 100 });
  const counts = await customerShipmentCounts(customers.map((c) => c.id));
  return { customers: customers.map((c) => ({ ...c, _count: counts[c.id] })) };
});
