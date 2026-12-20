import { z } from "zod";
import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";

const Schema = z.object({
  name: z.string().trim().min(2).max(60, "The name is too long (60 letters max).").optional(),
  phoneCode: z
    .string()
    .regex(/^\+\d{1,4}$/)
    .optional(),
  phoneLength: z.number().int().min(5).max(12).optional(),
  currencies: z
    .array(
      z
        .string()
        .length(3)
        .transform((s) => s.toUpperCase()),
    )
    .min(1)
    .optional(),
  // A wrong time zone would break every date of this country (and the saving of items). Only real ones.
  timeZone: z
    .string()
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "Unknown time zone. Use one like Africa/Addis_Ababa.")
    .optional(),
  active: z.boolean().optional(),
});

export const PATCH = route({ perm: "countries.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.country.findUniqueOrThrow({ where: { id: params.id } });
  const c = await db.country.update({ where: { id: params.id }, data });
  const d = diff(before as never, c as never);
  if (d.changed)
    await logActivity({
      user,
      action: "country.update",
      entity: "country",
      entityId: c.id,
      summary: `Changed country ${c.name}`,
      before: d.before,
      after: d.after,
      branchId: null,
    });
  return { country: c };
});
