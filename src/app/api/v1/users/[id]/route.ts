import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch, forgetSessions } from "@/lib/auth";
import { logActivity, diff } from "@/lib/activity";
import { freeLostTrips } from "@/modules/drivers/service";
import { checkWorker, checkTarget } from "@/modules/workers/service";
import { emailAddress } from "@/modules/email/rules";
import { emailAddressChanged } from "@/modules/email/alerts";
import { needsTwoStepRole } from "@/lib/permissions";

const Schema = z.object({
  name: z.string().trim().min(2).max(100, "The name is too long (100 letters max).").optional(),
  phone: z.string().min(5).max(30).optional(),
  roleId: z.string().optional(),
  branchId: z.string().nullable().optional(),
  active: z.boolean().optional(),
  email: emailAddress.optional(),
});

export const GET = route({ perm: "users.view" }, async ({ user, params }) => {
  const u = await db.user.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      name: true,
      phone: true,
      active: true,
      lockedAt: true,
      lastLoginAt: true,
      totpOnAt: true,
      email: true,
      roleId: true,
      branchId: true,
      role: true,
      branch: true,
      sessions: { select: { id: true, createdAt: true, lastSeenAt: true, userAgent: true, ip: true } },
    },
  });
  // The super admin is hidden from everyone else (like in the list).
  if (!u || !canSeeBranch(user, u.branchId) || (u.role.isSuperAdmin && !user.isSuperAdmin))
    fail(404, "Worker not found.");
  return { user: u };
});

export const PATCH = route({ perm: "users.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.user.findUniqueOrThrow({ where: { id: params.id }, include: { role: true } });
  if (before.role.isSuperAdmin && !user.isSuperAdmin) fail(403, "Only the super admin can change this account.");
  if (!canSeeBranch(user, before.branchId)) fail(404, "Worker not found.");
  if (before.id !== user.id) checkTarget(user, before.role);
  if (data.branchId !== undefined && !canSeeBranch(user, data.branchId))
    fail(403, "You can only move workers inside your own branch.");
  if (before.id === user.id && data.active === false) fail(400, "You cannot turn off your own account.");
  // Before, one wrong pick in the form could leave the company with no super admin, and nobody could undo it.
  if (before.id === user.id && before.role.isSuperAdmin && data.roleId && data.roleId !== before.roleId)
    fail(400, "You cannot take the super admin role from yourself. Another super admin can do it.", "roleId");
  const merged = {
    phone: data.phone,
    roleId: data.roleId ?? before.roleId,
    branchId: data.branchId !== undefined ? data.branchId : before.branchId,
  };
  const { phone } = await checkWorker(user, merged, data.roleId !== undefined && data.roleId !== before.roleId);
  if (phone && phone !== before.phone && (await db.user.findUnique({ where: { phone } })))
    fail(400, "A worker with this phone already exists.");
  const u = await db.user.update({
    where: { id: params.id },
    data: {
      name: data.name,
      phone: phone ?? undefined,
      roleId: data.roleId,
      branchId: data.branchId,
      active: data.active,
      email: data.email === undefined ? undefined : data.email || null,
    },
  });
  emailAddressChanged(u.id, before.email);
  // A worker who leaves is logged out everywhere. Their history stays.
  if (data.active === false) await db.session.deleteMany({ where: { userId: u.id } });
  // A new strong role (owner, or any role that sees all branches) needs the second login code: log in again with it.
  const newRole =
    data.roleId && data.roleId !== before.roleId ? await db.role.findUnique({ where: { id: data.roleId } }) : null;
  if (newRole && needsTwoStepRole(newRole) && !needsTwoStepRole(before.role))
    await db.session.deleteMany({ where: { userId: u.id } });
  forgetSessions(u.id);
  if (u.active !== before.active || u.roleId !== before.roleId || u.branchId !== before.branchId)
    await freeLostTrips(user);
  const d = diff(before as never, u as never);
  delete d.before.passwordHash;
  delete d.after.passwordHash;
  if (d.changed)
    await logActivity({
      user,
      action:
        data.active === false
          ? "user.turn_off"
          : data.active === true && !before.active
            ? "user.turn_on"
            : "user.update",
      entity: "user",
      entityId: u.id,
      summary: `${data.active === false ? "Turned off" : "Changed"} worker ${u.name}`,
      before: d.before,
      after: d.after,
      branchId: u.branchId,
    });
  return { ok: true };
});
