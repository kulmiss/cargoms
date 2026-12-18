import type { Prisma } from "@prisma/client";
import type { CurrentUser } from "@/lib/auth";

// Damage reports: who sees which, and when damage can still be reported.

/** A branch worker sees reports from their branch, and reports on items sent from or to their branch. */
export function damageScope(user: CurrentUser): Prisma.DamageReportWhereInput {
  if (user.allBranches) return {};
  const b = user.branchId ?? "__none__";
  return { OR: [{ branchId: b }, { shipment: { originBranchId: b } }, { shipment: { destBranchId: b } }] };
}

export const DAMAGE_STEPS_CLOSED = ["PICKED_UP", "CANCELLED", "RETURNED"];
