import type { Prisma } from "@prisma/client";
import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { can, type CurrentUser } from "@/lib/auth";
import { searchDigits } from "@/lib/phone";
import { codeSearch } from "@/modules/scan/parse";
import { SHIPMENT_STATUS } from "@/lib/status";
import { findBranchCustomers } from "@/modules/customers/in-branch";

// Quick search: code, phone or name. Answers while you type.
export const GET = route({}, async ({ req, user }) => {
  const q = (query(req).get("q") ?? "").trim();
  if (q.length < 2) return { shipments: [], customers: [], workers: [] };
  // Speed: a full item code (most searches: typed or scanned) needs no look at all the names.
  if (can(user, "shipments.view") && /^[A-Z]{3}-\d{5,6}$/.test(codeSearch(q))) {
    const found = await findItems({ AND: [branchItems(user), { code: { contains: codeSearch(q) } }] });
    if (found.length) return { shipments: found, customers: [], workers: [] };
  }
  const digits = searchDigits(q);
  const isPhone = digits.length >= 4 && /^\+?[\d\s-]+$/.test(q);

  // Speed: first find the matching people (small table), then their items by index.
  // Joining people inside the item search was slow with many items. We look at the 500 newest matching people.
  // Phones live on the customer; names are the names saved on each item (indexed for search).
  const people =
    can(user, "shipments.view") && isPhone
      ? (
          await db.customer.findMany({
            where: { phone: { contains: digits } },
            select: { id: true },
            orderBy: { updatedAt: "desc" },
            take: 500,
          })
        ).map((c) => c.id)
      : [];
  const byName: Prisma.ShipmentWhereInput[] = isPhone
    ? []
    : [{ senderName: { contains: q, mode: "insensitive" } }, { receiverName: { contains: q, mode: "insensitive" } }];
  const shipWhere: Prisma.ShipmentWhereInput = {
    AND: [
      branchItems(user),
      {
        OR: [
          { code: { contains: codeSearch(q) } },
          ...(people.length ? [{ senderId: { in: people } }, { receiverId: { in: people } }] : []),
          ...byName,
        ],
      },
    ],
  };
  const [shipments, customers, workers] = await Promise.all([
    can(user, "shipments.view") ? findItems(shipWhere) : [],
    can(user, "customers.view")
      ? user.allBranches
        ? db.customer.findMany({
            where: isPhone ? { phone: { contains: digits } } : { name: { contains: q, mode: "insensitive" } },
            take: 5,
            select: { id: true, name: true, phone: true },
          })
        : findBranchCustomers(user.branchId ?? "__none__", isPhone ? { phone: digits } : { name: q }, 5)
      : [],
    can(user, "users.view")
      ? db.user.findMany({
          where: {
            ...(user.allBranches ? {} : { branchId: user.branchId }),
            // Only the super admin sees the super admin (the same as in the workers list).
            ...(user.isSuperAdmin ? {} : { role: { isSuperAdmin: false } }),
            ...(isPhone ? { phone: { contains: digits } } : { name: { contains: q, mode: "insensitive" } }),
          },
          take: 4,
          select: { id: true, name: true, phone: true },
        })
      : [],
  ]);
  return { shipments, customers, workers };
});

/** The items this person may see. */
const branchItems = (user: CurrentUser): Prisma.ShipmentWhereInput =>
  user.allBranches ? {} : { OR: [{ originBranchId: user.branchId ?? "" }, { destBranchId: user.branchId ?? "" }] };

/** The 8 newest items that match. */
async function findItems(where: Prisma.ShipmentWhereInput) {
  const rows = await db.shipment.findMany({
    where,
    take: 8,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      code: true,
      status: true,
      senderName: true,
      receiverName: true,
      sender: { select: { name: true } },
      receiver: { select: { name: true } },
    },
  });
  return rows.map((s) => ({
    id: s.id,
    code: s.code,
    status: s.status,
    statusLabel: SHIPMENT_STATUS[s.status]?.label ?? s.status,
    sender: s.senderName || s.sender.name,
    receiver: s.receiverName || s.receiver.name,
  }));
}
