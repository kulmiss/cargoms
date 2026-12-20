import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

export const GET = route({}, async () => {
  const cities = await db.city.findMany({ orderBy: { name: "asc" }, include: { country: true } });
  return { cities };
});

const Schema = z.object({
  code: z
    .string()
    .regex(/^[A-Za-z]{3}$/, "City code has 3 letters, like ADD.")
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2, "Please type the city name.").max(60, "The name is too long (60 letters max)."),
  countryId: z.string().min(1, "Please pick a country."),
});

export const POST = route({ perm: "countries.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  if (await db.city.findUnique({ where: { code: data.code } })) fail(400, "This city code is already used.");
  const c = await db.city.create({ data });
  await logActivity({
    user,
    action: "city.create",
    entity: "city",
    entityId: c.id,
    summary: `Added city ${c.name} (${c.code})`,
    after: c,
    branchId: null,
  });
  return { city: c };
});
