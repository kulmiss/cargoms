import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity, diff } from "@/lib/activity";
import { CountryFields, phoneRange } from "@/modules/countries/rules";

const Schema = CountryFields.omit({ code: true }).partial().extend({ active: z.boolean().optional() });

export const PATCH = route({ perm: "countries.manage" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const before = await db.country.findUniqueOrThrow({ where: { id: params.id } });
  if (data.phoneLength !== undefined || data.phoneLengthMax !== undefined)
    Object.assign(
      data,
      phoneRange({
        phoneLength: data.phoneLength ?? before.phoneLength,
        phoneLengthMax: data.phoneLengthMax === undefined ? before.phoneLengthMax : data.phoneLengthMax,
      }),
    );
  // A money type that items use must stay. Without it, no branch of this country could take or give back that money.
  const gone = data.currencies ? before.currencies.filter((m) => !data.currencies!.includes(m)) : [];
  if (gone.length) {
    const here = { city: { countryId: before.id } };
    const used =
      (await db.shipment.findFirst({
        where: { currency: { in: gone }, OR: [{ originBranch: here }, { destBranch: here }] },
        select: { currency: true },
      })) ??
      (await db.moneyOut.findFirst({ where: { currency: { in: gone }, branch: here }, select: { currency: true } }));
    if (used) fail(400, `${used.currency} is already used in ${before.name}. You cannot take it away.`);
  }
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
