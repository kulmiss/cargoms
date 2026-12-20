// Lost phone: the super admin turns off the authenticator app of another person.
// That person sets up the app again at the next login. They are logged out everywhere now.
import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { forgetSessions } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const POST = route({ perm: "users.manage" }, async ({ user, params }) => {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can reset the authenticator app.");
  if (params.id === user.id)
    fail(403, "You can't reset your own app here. Ask your IT person to run: npm run reset-2fa -- <your phone>");
  const u = await db.user.findUnique({ where: { id: params.id } });
  if (!u) fail(404, "Worker not found.");
  await db.$transaction([
    db.user.update({
      where: { id: u!.id },
      data: { totpSecret: null, totpOnAt: null, totpLastStep: 0, backupCodes: [] },
    }),
    db.session.deleteMany({ where: { userId: u!.id } }),
    db.loginTicket.deleteMany({ where: { userId: u!.id } }),
  ]);
  forgetSessions(u!.id);
  await logActivity({
    user,
    action: "user.2fa_reset",
    entity: "user",
    entityId: u!.id,
    summary: `Reset the authenticator app of ${u!.name}`,
    branchId: u!.branchId,
  });
  return { ok: true };
});
