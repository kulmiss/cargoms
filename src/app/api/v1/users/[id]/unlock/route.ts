import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkTarget } from "@/modules/workers/service";

export const POST = route({ perm: "users.unlock" }, async ({ user, params }) => {
  const u = await db.user.findUnique({ where: { id: params.id }, include: { role: true } });
  if (!u || !canSeeBranch(user, u.branchId)) fail(404, "Worker not found.");
  // Same rule as for passwords: nobody can act on a stronger account (and only the super admin on the super admin).
  if (u!.role.isSuperAdmin && !user.isSuperAdmin) fail(403, "Only the super admin can change this account.");
  checkTarget(user, u!.role);
  await db.user.update({ where: { id: u!.id }, data: { lockedAt: null, failedLogins: 0 } });
  await logActivity({
    user,
    action: "user.unlock",
    entity: "user",
    entityId: u!.id,
    summary: `Unlocked ${u!.name}`,
    branchId: u!.branchId,
  });
  return { ok: true };
});
