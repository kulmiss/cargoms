import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

export const GET = route({}, async () => ({
  categories: await db.category.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
}));

const Schema = z.object({
  name: z.string().trim().min(2, "Please type the category name.").max(60, "The name is too long (60 letters max)."),
  mode: z.enum(["ITEM", "KG", "FIXED"]),
});

export const POST = route({ perm: "prices.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  // "small box" is the same as "Small box".
  if (await db.category.findFirst({ where: { name: { equals: data.name, mode: "insensitive" } } }))
    fail(400, "This category already exists.");
  const count = await db.category.count();
  const c = await db.category.create({ data: { ...data, sort: count } });
  await logActivity({
    user,
    action: "price.category_create",
    entity: "category",
    entityId: c.id,
    summary: `Added category ${c.name}`,
    after: c,
    branchId: null,
  });
  return { category: c };
});
