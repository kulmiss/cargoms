import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

// The customers of one branch: people who sent or got an item from or to this branch.
// The same rule as customerScope(), but fast. With the normal way the database read all items 4 times for one page.

type Match = { phone?: string; name?: string };
const matches = (m: Match) =>
  m.phone
    ? Prisma.sql`c.phone LIKE ${`%${m.phone}%`}`
    : m.name
      ? Prisma.sql`c.name ILIKE ${`%${m.name}%`}`
      : Prisma.sql`true`;

const ORDER = {
  name: Prisma.sql`c.name`,
  phone: Prisma.sql`c.phone`,
  since: Prisma.sql`c."createdAt"`,
  loyalty: Prisma.sql`c."loyaltyCount"`,
  updated: Prisma.sql`c."updatedAt"`,
};
export type CustomerSort = keyof typeof ORDER;

/** One page of the list: the ids in the right order, and how many there are. The items are read one time. */
export async function branchCustomers(
  branchId: string,
  m: Match,
  page: { sort: CustomerSort; order: "asc" | "desc"; skip: number; take: number },
) {
  const by = Prisma.sql`${ORDER[page.sort]} ${page.order === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`}`;
  const rows = await db.$queryRaw<{ id: string | null; total: number }[]>`
    WITH items AS MATERIALIZED (
      SELECT "senderId", "receiverId" FROM "Shipment" WHERE "originBranchId" = ${branchId} OR "destBranchId" = ${branchId}
    ), found AS MATERIALIZED (
      SELECT c.id, row_number() OVER (ORDER BY ${by}, c.id ASC) AS n FROM "Customer" c
      WHERE ${matches(m)} AND c.id IN (SELECT "senderId" FROM items UNION ALL SELECT "receiverId" FROM items)
    )
    SELECT f.id, t.total FROM (SELECT count(*)::int AS total FROM found) t
    LEFT JOIN found f ON f.n > ${page.skip} AND f.n <= ${page.skip + page.take}
    ORDER BY f.n`;
  return { ids: rows.flatMap((r) => (r.id ? [r.id] : [])), total: rows[0]?.total ?? 0 };
}

/** A few customers for the quick search. Each person who matches is looked up by index, and it stops when it has enough. */
export async function findBranchCustomers(branchId: string, m: Match, take: number) {
  return db.$queryRaw<{ id: string; name: string; phone: string }[]>`
    SELECT c.id, c.name, c.phone FROM "Customer" c
    CROSS JOIN LATERAL (
      (SELECT 1 FROM "Shipment" s WHERE s."senderId" = c.id AND (s."originBranchId" = ${branchId} OR s."destBranchId" = ${branchId}) LIMIT 1)
      UNION ALL
      (SELECT 1 FROM "Shipment" s WHERE s."receiverId" = c.id AND (s."originBranchId" = ${branchId} OR s."destBranchId" = ${branchId}) LIMIT 1)
      LIMIT 1
    ) mine
    WHERE ${matches(m)} LIMIT ${take}`;
}
