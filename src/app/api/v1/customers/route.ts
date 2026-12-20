import type { Prisma } from "@prisma/client";
import { route, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { searchDigits } from "@/lib/phone";
import { customerScope, shipmentScope } from "@/modules/shipments/service";
import { customerShipmentCounts } from "@/modules/shipments/counts";
import { getLoyalty } from "@/modules/loyalty/service";
import { levelFor, nextReward } from "@/lib/loyalty";

// The customers list, one page at a time: ?page=1&take=25&q=...&sort=name|phone|since&order=asc|desc
export const GET = route({ perm: "customers.view", feature: "customers" }, async ({ req, user }) => {
  const p = query(req);
  const q = (p.get("q") ?? "").trim();
  const digits = searchDigits(q);
  const where = q
    ? digits.length >= 3 && /^[\d\s+-]+$/.test(q)
      ? { phone: { contains: digits } }
      : { name: { contains: q, mode: "insensitive" as const } }
    : {};
  const page = Math.min(1_000_000, Math.max(1, Math.floor(Number(p.get("page"))) || 1)); // a giant page number must not crash
  const take = Math.min(100, Math.max(1, Math.floor(Number(p.get("take"))) || 100));
  const order: Prisma.SortOrder = p.get("order") === "asc" ? "asc" : "desc";
  const SORTS: Record<string, Prisma.CustomerOrderByWithRelationInput> = {
    name: { name: order },
    phone: { phone: order },
    since: { createdAt: order },
    loyalty: { loyaltyCount: order },
  };
  const sortBy = p.get("sort");
  if (sortBy && !SORTS[sortBy]) fail(400, "Unknown sort.");
  const scoped = { AND: [where, customerScope(user)] };
  const [customers, total] = await Promise.all([
    db.customer.findMany({
      where: scoped,
      orderBy: sortBy ? [SORTS[sortBy], { id: "asc" }] : [{ updatedAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * take,
      take,
    }),
    db.customer.count({ where: scoped }),
  ]);
  // Count only the items of this person's branch (owner: all branches).
  const [counts, loyalty] = await Promise.all([
    customerShipmentCounts(
      customers.map((c) => c.id),
      shipmentScope(user),
    ),
    getLoyalty(),
  ]);
  // Loyalty badge: shipments sent in ALL branches (the loyalty count), with the level color.
  // ready = their next shipment gets a discount (green badge).
  const badge = (n: number, used: number) => {
    const l = levelFor(loyalty.levels, n);
    const next = nextReward(loyalty, n, used);
    return { count: n, level: l?.name ?? null, color: l?.color ?? null, ready: next.ready, percent: next.percent };
  };
  return {
    customers: customers.map(({ loyaltyUsed, ...c }) => ({
      ...c,
      _count: counts[c.id],
      loyalty: badge(c.loyaltyCount, loyaltyUsed),
    })),
    loyaltyOn: loyalty.on,
    total,
    page,
    pages: Math.ceil(total / take),
  };
});
