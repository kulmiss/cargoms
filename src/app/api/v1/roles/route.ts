import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import {
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  withNeeds,
  canGiveAll,
  companyPermsInBranchRole,
  permLabel,
} from "@/lib/permissions";

export const GET = route({ perm: ["roles.manage", "users.view"] }, async ({ user }) => {
  const roles = await db.role.findMany({
    where: user.isSuperAdmin ? {} : { isSuperAdmin: false },
    orderBy: [{ builtIn: "desc" }, { name: "asc" }],
    include: { _count: { select: { users: true } } },
  });
  return { roles, groups: PERMISSION_GROUPS };
});

const Schema = z.object({
  name: z.string().trim().min(2, "Please type the role name.").max(60, "The name is too long (60 letters max)."),
  description: z.string().max(300, "The text is too long (300 letters max).").default(""),
  permissions: z.array(z.string()).default([]),
  allBranches: z.boolean().default(false),
});

export const POST = route({ perm: "roles.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  // A permission also brings what it needs (for example "Add and change workers" needs "See workers").
  const perms = withNeeds(data.permissions.filter((p) => ALL_PERMISSIONS.includes(p)));
  if (!canGiveAll(user, perms)) fail(403, "You cannot give a permission that you do not have.");
  if (data.allBranches && !user.allBranches)
    fail(403, "Only people who see all branches can make a role that sees all branches.");
  const company = companyPermsInBranchRole(perms, data.allBranches);
  if (company.length)
    fail(400, `"${permLabel(company[0])}" is for the whole company. Tick "Sees all branches" too, or take it away.`);
  if (await db.role.findFirst({ where: { name: { equals: data.name, mode: "insensitive" } }, select: { id: true } }))
    fail(400, "A role with this name already exists.", "name");
  const r = await db.role.create({ data: { ...data, permissions: perms } });
  await logActivity({
    user,
    action: "role.create",
    entity: "role",
    entityId: r.id,
    summary: `Made role ${r.name}`,
    after: r,
    branchId: null,
  });
  return { role: r };
});
