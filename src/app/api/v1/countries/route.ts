import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { KNOWN_COUNTRIES } from "@/lib/countries";
import { CountryFields, phoneRange } from "@/modules/countries/rules";

export const GET = route({}, async () => {
  const countries = await db.country.findMany({
    orderBy: { name: "asc" },
    include: { cities: { orderBy: { name: "asc" } } },
  });
  return { countries, known: KNOWN_COUNTRIES };
});

export const POST = route({ perm: "countries.manage" }, async ({ req, user }) => {
  const data = { ...(await body(req, CountryFields)) };
  Object.assign(data, phoneRange(data));
  if (await db.country.findUnique({ where: { code: data.code } })) fail(400, "This country is already added.");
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
