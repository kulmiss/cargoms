import { z } from "zod";
import { route, body, fail } from "@/lib/api";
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
  name: z
    .string()
    .trim()
    .min(2, "Please type the branch name.")
    .max(60, "The branch name is too long (60 letters max)."),
  cityId: z.string().min(1, "Please pick a city."),
  address: z.string().trim().max(200, "The address is too long (200 letters max).").default(""),
  phone: z.string().trim().max(30, "The phone is too long.").default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

export const POST = route({ perm: "branches.manage" }, async ({ req, user }) => {
  const data = await body(req, BranchSchema);
  // Two branches with the same name in one city would be mixed up everywhere (lists, receipts, messages).
  // The lock makes two clicks at the same moment wait for each other, so the check below sees the first one.
  const b = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"branch-name:" + data.cityId}))`;
    if (
      await tx.branch.findFirst({
        where: { cityId: data.cityId, name: { equals: data.name, mode: "insensitive" } },
        select: { id: true },
      })
    )
      fail(400, "This city already has a branch with this name.");
    return tx.branch.create({ data });
  });
  await logActivity({
    user,
    action: "branch.create",
    entity: "branch",
    entityId: b.id,
    summary: `Added branch ${b.name}`,
    after: b,
    branchId: b.id,
  });
  return { branch: b };
});
