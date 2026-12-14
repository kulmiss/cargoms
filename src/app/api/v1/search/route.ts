import type { Prisma } from "@prisma/client";
import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { cleanPhone } from "@/lib/phone";
import { SHIPMENT_STATUS } from "@/lib/status";
import { customerScope } from "@/modules/shipments/service";

// Quick search: code, phone or name. Answers while you type.
export const GET = route({}, async ({ req, user }) => {
  const q = (query(req).get("q") ?? "").trim();
  if (q.length < 2) return { shipments: [], customers: [], workers: [] };
  const digits = cleanPhone(q).replace("+", "");
  const isPhone = digits.length >= 4 && /^\+?[\d\s-]+$/.test(q);
  const scope: Prisma.ShipmentWhereInput = user.allBranches ? {} : { OR: [{ originBranchId: user.branchId ?? "" }, { destBranchId: user.branchId ?? "" }] };

  const shipWhere: Prisma.ShipmentWhereInput = {
    AND: [
      scope,
      {
        OR: [
          { code: { contains: q.toUpperCase() } },
          ...(isPhone ? [{ sender: { phone: { contains: digits } } }, { receiver: { phone: { contains: digits } } }] : []),
          ...(!isPhone ? [{ sender: { name: { contains: q, mode: "insensitive" as const } } }, { receiver: { name: { contains: q, mode: "insensitive" as const } } }] : []),
        ],
      },
    ],
  };
  const [shipments, customers, workers] = await Promise.all([
    can(user, "shipments.view")
      ? db.shipment.findMany({ where: shipWhere, take: 8, orderBy: { createdAt: "desc" }, select: { id: true, code: true, status: true, sender: { select: { name: true } }, receiver: { select: { name: true } } } })
      : [],
    can(user, "customers.view")
      ? db.customer.findMany({ where: { AND: [customerScope(user), isPhone ? { phone: { contains: digits } } : { name: { contains: q, mode: "insensitive" } }] }, take: 5, select: { id: true, name: true, phone: true } })
      : [],
    can(user, "users.view")
      ? db.user.findMany({ where: { ...(user.allBranches ? {} : { branchId: user.branchId }), ...(isPhone ? { phone: { contains: digits } } : { name: { contains: q, mode: "insensitive" } }) }, take: 4, select: { id: true, name: true, phone: true } })
      : [],
  ]);
  return {
    shipments: shipments.map((s) => ({ id: s.id, code: s.code, status: s.status, statusLabel: SHIPMENT_STATUS[s.status]?.label ?? s.status, sender: s.sender.name, receiver: s.receiver.name })),
    customers,
    workers,
  };
});
