import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { getSettings, mergeSetting } from "@/lib/settings";
import { taxOf, TAX_LIMITS as TL } from "@/lib/tax";

// TIN and VAT, for each country. It has its own right ("tax.manage"), so a role can have it without the other settings.
export const GET = route({ perm: "tax.manage" }, async () => {
  const [countries, s] = await Promise.all([
    db.country.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, currencies: true },
    }),
    getSettings(),
  ]);
  return { countries: countries.map((c) => ({ ...c, tax: taxOf(s.tax, c.id) })) };
});

const taxNumber = (what: string) =>
  z
    .string()
    .trim()
    .max(TL.maxNumber, `${what}: ${TL.maxNumber} letters and numbers max.`)
    .regex(/^[A-Za-z0-9 /.-]*$/, `${what}: only letters, numbers, spaces and - / . are allowed.`);

const Schema = z
  .object({
    countryId: z.string().min(1),
    tin: taxNumber("TIN number"),
    vatNo: taxNumber("VAT number"),
    vatOn: z.boolean(),
    vatPercent: z
      .number({ error: "VAT percent: please type a number, like 15." })
      .min(0, "VAT percent: 0 or more.")
      .max(TL.maxPercent, `VAT percent: ${TL.maxPercent} or less.`)
      .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "VAT percent: 2 numbers after the dot at most."),
  })
  .refine((t) => !t.vatOn || t.vatPercent > 0, {
    message: "Please type the VAT percent before you turn VAT on.",
    path: ["vatPercent"],
  });

export const PUT = route({ perm: "tax.manage" }, async ({ req, user }) => {
  const { countryId, ...tax } = await body(req, Schema);
  const country = await db.country.findUnique({ where: { id: countryId }, select: { name: true } });
  if (!country) fail(400, "Country not found.");
  const before = taxOf((await getSettings()).tax, countryId);
  if (JSON.stringify(before) !== JSON.stringify({ ...before, ...tax })) {
    await mergeSetting("tax", { [countryId]: tax });
    await logActivity({
      user,
      action: "settings.update",
      entity: "setting",
      entityId: "tax",
      summary: `Changed TIN and VAT of ${country!.name}`,
      before,
      after: tax,
      branchId: null,
    });
  }
  return { tax };
});
