import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { changeSetting, getSettings } from "@/lib/settings";
import { NO_TAX, taxOf, TAX_LIMITS as TL } from "@/lib/tax";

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

// Only what was changed is sent. So an old open window does not wipe what somebody else changed.
const Schema = z.object({
  countryId: z.string().min(1),
  tin: taxNumber("TIN number").optional(),
  vatNo: taxNumber("VAT number").optional(),
  vatOn: z.boolean().optional(),
  vatPercent: z
    .number({ error: "VAT percent: please type a number, like 15." })
    .min(0, "VAT percent: 0 or more.")
    .max(TL.maxPercent, `VAT percent: ${TL.maxPercent} or less.`)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "VAT percent: 2 numbers after the dot at most.")
    .optional(),
});

export const PUT = route({ perm: "tax.manage" }, async ({ req, user }) => {
  const { countryId, ...patch } = await body(req, Schema);
  const country = await db.country.findUnique({ where: { id: countryId }, select: { name: true } });
  if (!country) fail(400, "Country not found.");
  let before = NO_TAX;
  const all = await changeSetting("tax", (now) => {
    before = taxOf(now, countryId);
    const next = { ...before, ...patch };
    if (next.vatOn && !(next.vatPercent > 0))
      fail(400, "Please type the VAT percent before you turn VAT on.", "vatPercent");
    return { ...now, [countryId]: next };
  });
  const tax = taxOf(all, countryId);
  if (JSON.stringify(before) !== JSON.stringify(tax))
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
  return { tax };
});
