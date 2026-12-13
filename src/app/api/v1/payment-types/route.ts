import { z } from "zod";
import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

export const GET = route({}, async () => {
  const types = await db.paymentType.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }], include: { country: { select: { name: true } } } });
  return { types };
});

const Schema = z.object({
  name: z.string().min(2, "Please type a name, like telebirr."),
  kind: z.enum(["CASH", "MOBILE", "BANK"]),
  countryId: z.string().nullable().optional(),
  needsPhoto: z.boolean().default(true),
});

export const POST = route({ perm: "settings.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  const t = await db.paymentType.create({ data: { ...data, countryId: data.countryId || null } });
  await logActivity({ user, action: "payment_type.create", entity: "payment_type", entityId: t.id, summary: `Added payment type ${t.name}`, after: t, branchId: null });
  return { type: t };
});
