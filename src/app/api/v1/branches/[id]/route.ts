import { z } from "zod";
import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";

const Schema = z.object({
  name: z.string().min(2).optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  active: z.boolean().optional(),
  offReason: z.string().nullable().optional(),
});

export const PATCH = route({ perm: "branches.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.branch.findUniqueOrThrow({ where: { id: params.id } });
  if (data.active === true) data.offReason = null;
  const b = await db.branch.update({ where: { id: params.id }, data });
  const d = diff(before as never, b as never);
  const action = data.active === false && before.active ? "branch.turn_off" : data.active === true && !before.active ? "branch.turn_on" : "branch.update";
  if (d.changed) await logActivity({ user, action, entity: "branch", entityId: b.id, summary: action === "branch.turn_off" ? `Turned off branch ${b.name}` : action === "branch.turn_on" ? `Turned on branch ${b.name}` : `Changed branch ${b.name}`, before: d.before, after: d.after, branchId: b.id });
  return { branch: b };
});
