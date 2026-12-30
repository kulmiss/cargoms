import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";

const Schema = z.object({
  name: z.string().trim().min(2).max(60, "The name is too long (60 letters max).").optional(),
  mode: z.enum(["ITEM", "KG", "FIXED"]).optional(),
  active: z.boolean().optional(),
  sort: z.number().int().min(-1_000_000).max(1_000_000).optional(),
});

export const PATCH = route({ perm: "prices.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.category.findUniqueOrThrow({ where: { id: params.id } });
  if (
    data.name &&
    (await db.category.findFirst({
      where: { id: { not: before.id }, name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    }))
  )
    fail(400, "This category already exists.");
  const c = await db.category.update({ where: { id: params.id }, data });
  const d = diff(before as never, c as never);
  if (d.changed)
    await logActivity({
      user,
      action: "price.category_update",
      entity: "category",
      entityId: c.id,
      summary: `Changed category ${c.name}`,
      before: d.before,
      after: d.after,
      branchId: null,
    });
  return { category: c };
});
