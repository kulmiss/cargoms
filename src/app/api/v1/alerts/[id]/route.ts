import { route } from "@/lib/api";
import { db } from "@/lib/db";

export const POST = route({}, async ({ user, params }) => {
  await db.alertRead.createMany({ data: [{ alertId: params.id, userId: user.id }], skipDuplicates: true });
  return { ok: true };
});
