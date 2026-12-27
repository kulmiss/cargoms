import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";

const Schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please type the branch name.")
    .max(60, "The branch name is too long (60 letters max).")
    .optional(),
  address: z.string().trim().max(200, "The address is too long (200 letters max).").optional(),
  phone: z.string().trim().max(30, "The phone is too long.").optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  active: z.boolean().optional(),
  offReason: z.string().trim().max(300, "The reason is too long (300 letters max).").nullable().optional(),
});

export const PATCH = route({ perm: "branches.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.branch.findUniqueOrThrow({ where: { id: params.id } });
  if (
    data.name &&
    (await db.branch.findFirst({
      where: { cityId: before.cityId, id: { not: before.id }, name: { equals: data.name, mode: "insensitive" } },
      select: { id: true },
    }))
  )
    fail(400, "This city already has a branch with this name.");
  if (data.active === true) data.offReason = null;
  const b = await db.branch.update({ where: { id: params.id }, data });
  const d = diff(before as never, b as never);
  const action =
    data.active === false && before.active
      ? "branch.turn_off"
      : data.active === true && !before.active
        ? "branch.turn_on"
        : "branch.update";
  if (d.changed)
    await logActivity({
      user,
      action,
      entity: "branch",
      entityId: b.id,
      summary:
        action === "branch.turn_off"
          ? `Turned off branch ${b.name}`
          : action === "branch.turn_on"
            ? `Turned on branch ${b.name}`
            : `Changed branch ${b.name}`,
      before: d.before,
      after: d.after,
      branchId: b.id,
    });
  return { branch: b };
});
