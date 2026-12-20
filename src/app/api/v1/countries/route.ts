import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { KNOWN_COUNTRIES } from "@/lib/phone";

export const GET = route({}, async () => {
  const countries = await db.country.findMany({
    orderBy: { name: "asc" },
    include: { cities: { orderBy: { name: "asc" } } },
  });
  return { countries, known: KNOWN_COUNTRIES };
});

const Schema = z.object({
  code: z
    .string()
    .length(2, "Country code has 2 letters, like ET.")
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2, "Please type the country name.").max(60, "The name is too long (60 letters max)."),
  phoneCode: z.string().regex(/^\+\d{1,4}$/, "Phone code looks like +251."),
  phoneLength: z.number().int().min(5).max(12),
  currencies: z
    .array(
      z
        .string()
        .length(3)
        .transform((s) => s.toUpperCase()),
    )
    .min(1, "Add at least one money type."),
  // A wrong time zone would break every date of this country (and the saving of items). Only real ones.
  timeZone: z.string().refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone. Use one like Africa/Addis_Ababa."),
});

export const POST = route({ perm: "countries.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  if (await db.country.findUnique({ where: { code: data.code } })) fail(400, "This country is already added.");
  try {
    new Intl.DateTimeFormat("en", { timeZone: data.timeZone });
  } catch {
    fail(400, "The time zone is not right.");
  }
  const c = await db.country.create({ data });
  await logActivity({
    user,
    action: "country.create",
    entity: "country",
    entityId: c.id,
    summary: `Added country ${c.name}`,
    after: c,
    branchId: null,
  });
  return { country: c };
});
