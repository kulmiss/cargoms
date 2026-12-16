import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

export const GET = route({}, async () => {
  const types = await db.paymentType.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }], include: { country: { select: { name: true } } } });
  return { types };
});

const Schema = z.object({
  name: z.string().trim().min(2, "Please type a name, like telebirr.").max(40, "The name is too long (40 letters max)."),
  kind: z.enum(["CASH", "MOBILE", "BANK"]),
  countryId: z.string().nullable().optional(),
  needsPhoto: z.boolean().default(true),
});

export const POST = route({ perm: "settings.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  // Two payment types with the same name would be mixed up in the money check.
  if (await db.paymentType.findFirst({ where: { name: { equals: data.name, mode: "insensitive" }, countryId: data.countryId || null }, select: { id: true } })) fail(400, "A payment type with this name already exists.");
  const t = await db.paymentType.create({ data: { ...data, countryId: data.countryId || null } });
  await logActivity({ user, action: "payment_type.create", entity: "payment_type", entityId: t.id, summary: `Added payment type ${t.name}`, after: t, branchId: null });
  return { type: t };
});
