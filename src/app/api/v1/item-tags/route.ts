import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

// Item tags: what can be inside a box. Everybody can read them, only the super admin changes them.
export const GET = route({}, async () => ({
  tags: await db.itemTag.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
}));

const Schema = z.object({
  name: z.string().trim().min(2, "Please type the name of the tag.").max(60, "The name is too long (60 letters max)."),
});

export const POST = route({ perm: "settings.manage" }, async ({ req, user }) => {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can change the item tags.");
  const data = await body(req, Schema);
  // "clothes" is the same as "Clothes".
  if (await db.itemTag.findFirst({ where: { name: { equals: data.name, mode: "insensitive" } } }))
    fail(400, "This tag already exists.");
  const tag = await db.itemTag.create({ data });
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "itemTags",
    summary: `Added item tag ${tag.name}`,
    after: { name: tag.name },
    branchId: null,
  });
  return { tag };
});
