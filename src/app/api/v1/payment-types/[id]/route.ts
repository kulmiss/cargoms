import { z } from "zod";
import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";

const Schema = z.object({ name: z.string().min(2).optional(), needsPhoto: z.boolean().optional(), active: z.boolean().optional() });

export const PATCH = route({ perm: "settings.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.paymentType.findUniqueOrThrow({ where: { id: params.id } });
  const t = await db.paymentType.update({ where: { id: params.id }, data });
  const d = diff(before as never, t as never);
  if (d.changed) await logActivity({ user, action: "payment_type.update", entity: "payment_type", entityId: t.id, summary: `Changed payment type ${t.name}`, before: d.before, after: d.after, branchId: null });
  return { type: t };
});
