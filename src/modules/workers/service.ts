import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { normalizePhone, cleanPhone, phoneSize } from "@/lib/phone";

/** Check phone, role and branch for a new or changed worker. */
export async function checkWorker(
  actor: { isSuperAdmin: boolean; allBranches?: boolean; permissions?: string[] },
  data: { phone?: string; roleId?: string; branchId?: string | null },
  newRole = true,
) {
  let phone: string | undefined;
  let role = null;
  if (data.roleId) {
    role = await db.role.findUnique({ where: { id: data.roleId } });
    if (!role) fail(400, "This role does not exist.");
    if (role!.isSuperAdmin && !actor.isSuperAdmin) fail(403, "Only the super admin can give the super admin role.");
    // Nobody (but the super admin) can give a role that is stronger than their own.
    // The owner too: a role the super admin made with more rights (for example Feature Switches) is not for the owner to give.
    if (newRole && !actor.isSuperAdmin) {
      const mine = new Set([...(actor.permissions ?? []), "trips.drive"]);
      if ((role!.allBranches && !actor.allBranches) || role!.permissions.some((p) => !mine.has(p)))
        fail(403, "You cannot give a role that can do more than your own role.");
    }
    if (!role!.allBranches && !data.branchId) fail(400, "Please pick the worker's branch.");
  }
  if (data.branchId) {
    const b = await db.branch.findUnique({
      where: { id: data.branchId },
      include: { city: { include: { country: true } } },
    });
    if (!b) fail(400, "This branch does not exist.");
    if (data.phone) {
      phone = normalizePhone(data.phone, b!.city.country) ?? undefined;
      if (!phone)
        fail(
          400,
          `The phone number is not right for ${b!.city.country.name} (${b!.city.country.phoneCode} and ${phoneSize(b!.city.country)} numbers).`,
        );
    }
  } else if (data.phone) {
    const p = cleanPhone(data.phone);
    if (!/^\+\d{8,15}$/.test(p)) fail(400, "Please type the full phone number with country code, like +251911223344.");
    phone = p;
  }
  return { phone, role };
}

/** People can only change workers whose role is not stronger than their own (the owner too). Only the super admin can change everyone. */
export function checkTarget(
  actor: { isSuperAdmin: boolean; allBranches?: boolean; permissions?: string[] },
  target: { allBranches: boolean; isSuperAdmin: boolean; permissions: string[] },
) {
  if (actor.isSuperAdmin) return;
  const mine = new Set([...(actor.permissions ?? []), "trips.drive"]);
  if (target.isSuperAdmin || (target.allBranches && !actor.allBranches) || target.permissions.some((p) => !mine.has(p)))
    fail(
      403,
      actor.allBranches
        ? "This worker's role can do more than your own role. Ask the super admin."
        : "This worker's role can do more than your own role. You cannot change it.",
    );
}

/** Same rule as checkTarget, but answers yes or no (for buttons). */
export function canActOn(actor: Parameters<typeof checkTarget>[0], target: Parameters<typeof checkTarget>[1]) {
  try {
    checkTarget(actor, target);
    return true;
  } catch {
    return false;
  }
}
