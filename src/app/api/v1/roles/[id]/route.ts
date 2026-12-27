import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";
import { forgetSessions } from "@/lib/auth";
import { freeLostTrips } from "@/modules/drivers/service";
import {
  ALL_PERMISSIONS,
  withNeeds,
  canGiveAll,
  companyPermsInBranchRole,
  permLabel,
  needsTwoStepRole,
} from "@/lib/permissions";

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
    if (!canGiveAll(user, before.permissions) || (before.allBranches && !user.allBranches))
      fail(403, "This role can do more than your own role. Ask the super admin.");
    if (data.allBranches && !user.allBranches)
      fail(403, "Only people who see all branches can make a role that sees all branches.");
  }
  if (data.permissions) {
    data.permissions = withNeeds(data.permissions.filter((p) => ALL_PERMISSIONS.includes(p)));
    const added = data.permissions.filter((p) => !before.permissions.includes(p));
    if (!canGiveAll(user, added)) fail(403, "You cannot give a permission that you do not have.");
  }
  const company = companyPermsInBranchRole(
    data.permissions ?? before.permissions,
    data.allBranches ?? before.allBranches,
  );
  if (company.length)
    fail(400, `"${permLabel(company[0])}" is for the whole company. Tick "Sees all branches" too, or take it away.`);
  if (before.key === "owner" && !user.isSuperAdmin) fail(403, "Only the super admin can change the owner role.");
  if (
    data.name &&
    (await db.role.findFirst({
      where: { id: { not: before.id }, name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    }))
  )
    fail(400, "A role with this name already exists.", "name");
  // Before, these workers were left without any branch: they could log in, but every page was empty.
  if (before.allBranches && data.allBranches === false) {
    const lost = await db.user.findMany({
      where: { roleId: before.id, branchId: null, active: true },
      select: { name: true },
      orderBy: { name: "asc" },
      take: 3,
    });
    if (lost.length)
      fail(
        400,
        `These workers have no branch: ${lost.map((u) => u.name).join(", ")}. Give them a branch first (on the Workers page), then take away "Sees all branches".`,
      );
  }
  const r = await db.role.update({ where: { id: params.id }, data });
  // The role became strong (it now needs the second login code): its workers log in again, with the code.
  if (!needsTwoStepRole(before) && needsTwoStepRole(r))
    await db.session.deleteMany({ where: { user: { roleId: r.id } } });
  forgetSessions();
  if (before.permissions.includes("trips.drive") && !r.permissions.includes("trips.drive")) await freeLostTrips(user);
  const d = diff(before as never, r as never);
  if (d.changed)
    await logActivity({
      user,
      action: "role.update",
      entity: "role",
      entityId: r.id,
      summary: `Changed role ${r.name}`,
      before: d.before,
      after: d.after,
      branchId: null,
    });
  return { role: r };
});

export const DELETE = route({ perm: "roles.manage" }, async ({ user, params }) => {
  const r = await db.role.findUniqueOrThrow({
    where: { id: params.id },
    include: { _count: { select: { users: true } } },
  });
  if (r.builtIn) fail(400, "Ready-made roles cannot be removed.");
  if (
    !user.isSuperAdmin &&
    (r.isSuperAdmin || !canGiveAll(user, r.permissions) || (r.allBranches && !user.allBranches))
  )
    fail(403, "This role can do more than your own role. Ask the super admin.");
  if (r._count.users > 0) fail(400, "Some workers have this role. Give them another role first.");
  await db.role.delete({ where: { id: r.id } });
  await logActivity({
    user,
    action: "role.delete",
    entity: "role",
    entityId: r.id,
    summary: `Removed role ${r.name}`,
    before: r,
    branchId: null,
  });
  return { ok: true };
});
