import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";
import { forgetSessions } from "@/lib/auth";
import { ALL_PERMISSIONS, withNeeds } from "@/lib/permissions";

const Schema = z.object({
  name: z.string().trim().min(2).max(60, "The name is too long (60 letters max).").optional(),
  description: z.string().max(300, "The text is too long (300 letters max).").optional(),
  permissions: z.array(z.string()).optional(),
  allBranches: z.boolean().optional(),
});

export const PATCH = route({ perm: "roles.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.role.findUniqueOrThrow({ where: { id: params.id } });
  if (before.isSuperAdmin) fail(403, "The super admin role always has every permission.");
  // Nobody (but the super admin) can change a role that can do more than their own role.
  // A one-branch worker can't change a role that sees all branches, or make a role see all branches.
  if (!user.isSuperAdmin) {
    if (before.permissions.some((p) => !user.permissions.includes(p)) || (before.allBranches && !user.allBranches)) fail(403, "This role can do more than your own role. Ask the super admin.");
    if (data.allBranches && !user.allBranches) fail(403, "Only people who see all branches can make a role that sees all branches.");
  }
  if (data.permissions) {
    data.permissions = withNeeds(data.permissions.filter((p) => ALL_PERMISSIONS.includes(p)));
    const added = data.permissions.filter((p) => !before.permissions.includes(p));
    if (!user.isSuperAdmin && added.some((p) => !user.permissions.includes(p))) fail(403, "You cannot give a permission that you do not have.");
  }
  if (before.key === "owner" && !user.isSuperAdmin) fail(403, "Only the super admin can change the owner role.");
  const r = await db.role.update({ where: { id: params.id }, data });
  forgetSessions();
  const d = diff(before as never, r as never);
  if (d.changed) await logActivity({ user, action: "role.update", entity: "role", entityId: r.id, summary: `Changed role ${r.name}`, before: d.before, after: d.after, branchId: null });
  return { role: r };
});

export const DELETE = route({ perm: "roles.manage" }, async ({ user, params }) => {
  const r = await db.role.findUniqueOrThrow({ where: { id: params.id }, include: { _count: { select: { users: true } } } });
  if (r.builtIn) fail(400, "Ready-made roles cannot be removed.");
  if (!user.isSuperAdmin && (r.isSuperAdmin || r.permissions.some((p) => !user.permissions.includes(p)) || (r.allBranches && !user.allBranches))) fail(403, "This role can do more than your own role. Ask the super admin.");
  if (r._count.users > 0) fail(400, "Some workers have this role. Give them another role first.");
  await db.role.delete({ where: { id: r.id } });
  await logActivity({ user, action: "role.delete", entity: "role", entityId: r.id, summary: `Removed role ${r.name}`, before: r, branchId: null });
  return { ok: true };
});
