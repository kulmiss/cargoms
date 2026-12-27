import type { Prisma } from "@prisma/client";
import type { CurrentUser } from "@/lib/auth";

// Damage reports: who sees which, and when damage can still be reported.

/** A branch worker sees reports from their branch, and reports on items sent from or to their branch. */
export function damageScope(user: CurrentUser): Prisma.DamageReportWhereInput {
  if (user.allBranches) return {};
  const b = user.branchId ?? "__none__";
  // One question about the item, not two: the database then reads the items only once.
  return { OR: [{ branchId: b }, { shipment: { OR: [{ originBranchId: b }, { destBranchId: b }] } }] };
}

export const DAMAGE_STEPS_CLOSED = ["PICKED_UP", "CANCELLED", "RETURNED"];

/** What we need to know about an item to decide who may report damage on it. */
export const damageItemSelect = {
  id: true,
  code: true,
  status: true,
  originBranchId: true,
  destBranchId: true,
  batch: { select: { driverOutId: true, driverInId: true } },
  boxes: { select: { id: true, number: true, tagNames: true, description: true }, orderBy: { number: "asc" } },
} satisfies Prisma.ShipmentSelect;

/**
 * May this person report damage on this item?
 * - A worker with the "Report damaged items" right: items sent from or to their branch (the owner: all).
 * - A driver: items in a batch they take to the airport or bring from the airport (Drivers feature on).
 */
export function mayReportDamage(
  user: CurrentUser,
  s: {
    originBranchId: string;
    destBranchId: string;
    batch: { driverOutId: string | null; driverInId: string | null } | null;
  },
  driversOn: boolean,
) {
  const can = (p: string) => user.isSuperAdmin || user.permissions.includes(p);
  if (
    can("damage.report") &&
    (user.allBranches || s.originBranchId === user.branchId || s.destBranchId === user.branchId)
  )
    return true;
  return (
    driversOn && can("trips.drive") && !!s.batch && (s.batch.driverOutId === user.id || s.batch.driverInId === user.id)
  );
}
