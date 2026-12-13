import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { ALL_PERMISSIONS, PERMISSION_GROUPS } from "@/lib/permissions";

export const GET = route({ perm: ["roles.manage", "users.view"] }, async ({ user }) => {
  const roles = await db.role.findMany({
    where: user.isSuperAdmin ? {} : { isSuperAdmin: false },
    orderBy: [{ builtIn: "desc" }, { name: "asc" }],
    include: { _count: { select: { users: true } } },
  });
  return { roles, groups: PERMISSION_GROUPS };
});

const Schema = z.object({
  name: z.string().min(2, "Please type the role name."),
  description: z.string().default(""),
  permissions: z.array(z.string()).default([]),
  allBranches: z.boolean().default(false),
});

export const POST = route({ perm: "roles.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  const perms = data.permissions.filter((p) => ALL_PERMISSIONS.includes(p));
  if (!user.isSuperAdmin && perms.some((p) => !user.permissions.includes(p))) fail(403, "You cannot give a permission that you do not have.");
  if (await db.role.findUnique({ where: { name: data.name } })) fail(400, "A role with this name already exists.");
  const r = await db.role.create({ data: { ...data, permissions: perms } });
  await logActivity({ user, action: "role.create", entity: "role", entityId: r.id, summary: `Made role ${r.name}`, after: r, branchId: null });
  return { role: r };
});
