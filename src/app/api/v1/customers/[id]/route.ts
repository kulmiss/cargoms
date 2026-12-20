import { z } from "zod";
import { personName } from "@/lib/limits";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { customerScope } from "@/modules/shipments/service";

const Schema = z.object({ name: personName("Please type the name.") });

export const PATCH = route({ perm: "customers.edit", feature: "customers" }, async ({ req, user, params }) => {
  const { name } = await body(req, Schema);
  const before = await db.customer.findFirst({ where: { AND: [{ id: params.id }, customerScope(user)] } });
  if (!before) fail(404, "Customer not found.");
  const c = await db.customer.update({ where: { id: params.id }, data: { name } });
  await logActivity({
    user,
    action: "customer.update",
    entity: "customer",
    entityId: c.id,
    summary: `Changed customer name ${before!.name} → ${c.name}`,
    before: { name: before!.name },
    after: { name },
  });
  return { customer: c };
});
