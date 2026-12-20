import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch, forgetSessions } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkTarget } from "@/modules/workers/service";
import { deviceName } from "@/lib/device";

// Log a worker out of ONE device (from the "Online now" page).
export const DELETE = route({ perm: "users.logoutAll" }, async ({ user, params }) => {
  const s = await db.session.findUnique({ where: { id: params.id }, include: { user: { include: { role: true } } } });
  const u = s?.user;
  // The super admin is hidden from everyone else, so "not found" (not "not allowed").
  if (!s || !u || !canSeeBranch(user, u.branchId) || (u.role.isSuperAdmin && !user.isSuperAdmin))
    fail(404, "This login is already closed.");
  if (s!.id === user.sessionId) fail(400, 'This is you, on this device. Use "Log out" in the menu.');
  // Nobody can log out a stronger account.
  checkTarget(user, u!.role);
  await db.session.deleteMany({ where: { id: s!.id } });
  forgetSessions(u!.id);
  await logActivity({
    user,
    action: "user.logout_device",
    entity: "user",
    entityId: u!.id,
    summary: `Logged ${u!.name} out of one device (${deviceName(s!.userAgent)})`,
    branchId: u!.branchId,
  });
  return { ok: true };
});
