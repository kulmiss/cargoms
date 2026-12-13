import { z } from "zod";
import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

// Every logged-in worker can see the branch list (needed to pick the pickup branch).
export const GET = route({}, async () => {
  const branches = await db.branch.findMany({
    orderBy: [{ city: { name: "asc" } }, { name: "asc" }],
    include: { city: { include: { country: true } }, _count: { select: { users: { where: { active: true } } } } },
  });
  return { branches };
});

const BranchSchema = z.object({
  name: z.string().min(2, "Please type the branch name."),
  cityId: z.string().min(1, "Please pick a city."),
  address: z.string().default(""),
  phone: z.string().default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

export const POST = route({ perm: "branches.manage" }, async ({ req, user }) => {
  const data = await body(req, BranchSchema);
  const b = await db.branch.create({ data });
  await logActivity({ user, action: "branch.create", entity: "branch", entityId: b.id, summary: `Added branch ${b.name}`, after: b, branchId: b.id });
  return { branch: b };
});
