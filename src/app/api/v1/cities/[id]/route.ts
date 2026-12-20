import { z } from "zod";
import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";

const Schema = z.object({
  name: z.string().trim().min(2).max(60, "The name is too long (60 letters max).").optional(),
  active: z.boolean().optional(),
});

export const PATCH = route({ perm: "countries.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.city.findUniqueOrThrow({ where: { id: params.id } });
  const c = await db.city.update({ where: { id: params.id }, data });
  const d = diff(before as never, c as never);
  if (d.changed)
    await logActivity({
      user,
      action: "city.update",
      entity: "city",
      entityId: c.id,
      summary: `Changed city ${c.name}`,
      before: d.before,
      after: d.after,
      branchId: null,
    });
  return { city: c };
});
