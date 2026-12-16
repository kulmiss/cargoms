import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { normalizePhone, cleanPhone } from "@/lib/phone";

/** Check phone, role and branch for a new or changed worker. */
export async function checkWorker(actor: { isSuperAdmin: boolean; allBranches?: boolean; permissions?: string[] }, data: { phone?: string; roleId?: string; branchId?: string | null }, newRole = true) {
  let phone: string | undefined;
  let role = null;
  if (data.roleId) {
    role = await db.role.findUnique({ where: { id: data.roleId } });
    if (!role) fail(400, "This role does not exist.");
    if (role!.isSuperAdmin && !actor.isSuperAdmin) fail(403, "Only the super admin can give the super admin role.");
    // Someone who works for one branch cannot give a role that is stronger than their own.
    if (newRole && !actor.isSuperAdmin && !actor.allBranches) {
      const mine = new Set([...(actor.permissions ?? []), "trips.drive"]);
      if (role!.allBranches || role!.permissions.some((p) => !mine.has(p))) fail(403, "You cannot give a role that can do more than your own role.");
    }
    if (!role!.allBranches && !data.branchId) fail(400, "Please pick the worker's branch.");
  }
  if (data.branchId) {
    const b = await db.branch.findUnique({ where: { id: data.branchId }, include: { city: { include: { country: true } } } });
    if (!b) fail(400, "This branch does not exist.");
    if (data.phone) {
      phone = normalizePhone(data.phone, b!.city.country) ?? undefined;
      if (!phone) fail(400, `The phone number is not right for ${b!.city.country.name} (${b!.city.country.phoneCode} and ${b!.city.country.phoneLength} numbers).`);
    }
  } else if (data.phone) {
    const p = cleanPhone(data.phone);
    if (!/^\+\d{8,15}$/.test(p)) fail(400, "Please type the full phone number with country code, like +251911223344.");
    phone = p;
  }
  return { phone, role };
}


/** Someone who works for one branch can only change workers whose role is not stronger than their own. */
export function checkTarget(actor: { isSuperAdmin: boolean; allBranches?: boolean; permissions?: string[] }, target: { allBranches: boolean; isSuperAdmin: boolean; permissions: string[] }) {
  if (actor.isSuperAdmin || actor.allBranches) return;
  const mine = new Set([...(actor.permissions ?? []), "trips.drive"]);
  if (target.isSuperAdmin || target.allBranches || target.permissions.some((p) => !mine.has(p))) fail(403, "This worker's role can do more than your own role. Ask the owner.");
}
