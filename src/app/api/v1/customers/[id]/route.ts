import { z } from "zod";
import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

const Schema = z.object({ name: z.string().trim().min(2) });

export const PATCH = route({ perm: "customers.edit", feature: "customers" }, async ({ req, user, params }) => {
  const { name } = await body(req, Schema);
  const before = await db.customer.findUniqueOrThrow({ where: { id: params.id } });
  const c = await db.customer.update({ where: { id: params.id }, data: { name } });
  await logActivity({ user, action: "customer.update", entity: "customer", entityId: c.id, summary: `Changed customer name ${before.name} → ${c.name}`, before: { name: before.name }, after: { name } });
  return { customer: c };
});
