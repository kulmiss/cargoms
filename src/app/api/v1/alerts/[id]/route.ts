import { route, fail } from "@/lib/api";
import { alertWhere } from "@/lib/alerts";
import { db } from "@/lib/db";

export const POST = route({}, async ({ user, params }) => {
  // Only alerts this person can see (an unknown id is not a crash).
  if (!(await db.alert.findFirst({ where: { AND: [{ id: params.id }, alertWhere(user)] }, select: { id: true } })))
    fail(404, "Alert not found.");
  await db.alertRead.createMany({ data: [{ alertId: params.id, userId: user.id }], skipDuplicates: true });
  return { ok: true };
});
