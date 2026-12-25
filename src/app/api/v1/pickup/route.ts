import { route, query } from "@/lib/api";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { searchDigits } from "@/lib/phone";
import { itemNames } from "@/modules/shipments/service";
import { toNum, round2 } from "@/lib/money";
import { codeSearch, parseScan } from "@/modules/scan/parse";
import { boxCounts } from "@/modules/shipments/counts";

// Find items to give out at my branch: by code, by scan, or by receiver phone.
export const GET = route({ perm: "pickup.do", feature: "pickup" }, async ({ req, user }) => {
  const q = (query(req).get("q") ?? "").trim();
  const where: Prisma.ShipmentWhereInput = { status: { in: ["READY", "ARRIVED"] } };
  if (!user.allBranches) where.destBranchId = user.branchId ?? "__none__";
  if (q) {
    const p = parseScan(q);
    const digits = searchDigits(q);
    if (p)
      where.OR = [{ code: p.code }, { returnOf: { code: p.code } }]; // the old code finds the trip back too
    else if (digits.length >= 4 && /^[\d\s+-]+$/.test(q)) where.receiver = { phone: { contains: digits } };
    else where.OR = [{ code: { contains: codeSearch(q) } }, { receiverName: { contains: q, mode: "insensitive" } }];
  } else where.status = "READY";
  const rows = await db.shipment.findMany({
    where,
    orderBy: { readyAt: "desc" },
    take: q ? 20 : 50,
    select: {
      id: true,
      code: true,
      status: true,
      readyAt: true,
      returnOf: { select: { code: true } },
      notPickedUpAt: true,
      decision: true,
      payer: true,
      total: true,
      currency: true,
      receiverName: true,
      receiver: { select: { name: true, phone: true } },
      originBranch: { select: { name: true, city: { select: { name: true } } } },
      payments: { select: { amount: true } },
    },
  });
  const boxes = await boxCounts(rows.map((r) => r.id));
  return {
    shipments: rows.map(({ payments, ...r }) => ({
      ...itemNames(r),
      _count: { boxes: boxes[r.id] ?? 0 },
      total: toNum(r.total),
      due: round2(toNum(r.total) - payments.reduce((t, p) => t + toNum(p.amount), 0)),
    })),
  };
});
