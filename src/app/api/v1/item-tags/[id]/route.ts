import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";

const Schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please type the name of the tag.")
    .max(60, "The name is too long (60 letters max).")
    .optional(),
  active: z.boolean().optional(),
});

// A new name is only for new items: a box keeps the name it was saved with.
export const PATCH = route({ perm: "settings.manage" }, async ({ req, user, params }) => {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can change the item tags.");
  const data = await body(req, Schema);
  const before = await db.itemTag.findUnique({ where: { id: params.id } });
  if (!before) fail(404, "Tag not found.");
  if (
    data.name &&
    (await db.itemTag.findFirst({
      where: { id: { not: params.id }, name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    }))
  )
    fail(400, "This tag already exists.");
  const tag = await db.itemTag.update({ where: { id: params.id }, data });
  const d = diff(before as never, tag as never);
  if (d.changed)
    await logActivity({
      user,
      action: "settings.update",
      entity: "setting",
      entityId: "itemTags",
      summary: `Changed item tag ${tag.name}`,
      before: d.before,
      after: d.after,
      branchId: null,
    });
  return { tag };
});
