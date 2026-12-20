import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch, forgetSessions } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkTarget } from "@/modules/workers/service";

export const POST = route({ perm: "users.logoutAll" }, async ({ user, params }) => {
  const u = await db.user.findUnique({ where: { id: params.id }, include: { role: true } });
  if (!u || !canSeeBranch(user, u.branchId)) fail(404, "Worker not found.");
  // Same rule as for passwords: nobody can act on a stronger account (and only the super admin on the super admin).
  if (u!.role.isSuperAdmin && !user.isSuperAdmin) fail(403, "Only the super admin can change this account.");
  checkTarget(user, u!.role);
  const r = await db.session.deleteMany({ where: { userId: u!.id } });
  forgetSessions(u!.id);
  await logActivity({
    user,
    action: "user.logout_all",
    entity: "user",
    entityId: u!.id,
    summary: `Logged ${u!.name} out of all devices (${r.count})`,
    branchId: u!.branchId,
  });
  return { ok: true, count: r.count };
});
