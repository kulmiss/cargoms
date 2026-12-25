import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { hashPassword, forgetSessions, canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { checkNewPassword } from "@/lib/password-rules";
import { checkTarget } from "@/modules/workers/service";

const Schema = z.object({
  password: z
    .string()
    .min(6, "The password must have at least 6 letters or numbers.")
    .max(72, "The password is too long (72 letters max)."),
});

// The owner sets a new password for a worker (when SMS reset is not possible).
export const POST = route({ perm: "users.manage" }, async ({ req, user, params }) => {
  const { password } = await body(req, Schema);
  // Your own password: use "Change my password" (it asks for the old one). Else anyone at your open computer could change it.
  if (params.id === user.id)
    fail(403, 'To change your own password, use "Change my password". It asks for your old password.');
  const u = await db.user.findUniqueOrThrow({ where: { id: params.id }, include: { role: true } });
  if (u.role.isSuperAdmin && !user.isSuperAdmin) fail(403, "Only the super admin can change this account.");
  if (!canSeeBranch(user, u.branchId)) fail(404, "Worker not found.");
  checkTarget(user, u.role);
  checkNewPassword(password, u.phone);
  await db.user.update({
    where: { id: u.id },
    data: { passwordHash: await hashPassword(password), lockedAt: null, failedLogins: 0 },
  });
  await db.session.deleteMany({ where: { userId: u.id } });
  // A half-done login with the OLD password (waiting for the app code) stops too.
  await db.loginTicket.deleteMany({ where: { userId: u.id } });
  forgetSessions(u.id);
  await logActivity({
    user,
    action: "user.set_password",
    entity: "user",
    entityId: u.id,
    summary: `Set a new password for ${u.name}`,
    branchId: u.branchId,
  });
  return { ok: true };
});
