import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const POST = route({ perm: "users.unlock" }, async ({ user, params }) => {
  const u = await db.user.findUnique({ where: { id: params.id } });
  if (!u || !canSeeBranch(user, u.branchId)) fail(404, "Worker not found.");
  await db.user.update({ where: { id: u!.id }, data: { lockedAt: null, failedLogins: 0 } });
  await logActivity({ user, action: "user.unlock", entity: "user", entityId: u!.id, summary: `Unlocked ${u!.name}`, branchId: u!.branchId });
  return { ok: true };
});
