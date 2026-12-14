import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch, forgetSessions } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const POST = route({ perm: "users.logoutAll" }, async ({ user, params }) => {
  const u = await db.user.findUnique({ where: { id: params.id } });
  if (!u || !canSeeBranch(user, u.branchId)) fail(404, "Worker not found.");
  const r = await db.session.deleteMany({ where: { userId: u!.id } });
  forgetSessions(u!.id);
  await logActivity({ user, action: "user.logout_all", entity: "user", entityId: u!.id, summary: `Logged ${u!.name} out of all devices (${r.count})`, branchId: u!.branchId });
  return { ok: true, count: r.count };
});
