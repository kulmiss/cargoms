import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";

const Schema = z.object({ phoneId: z.string().min(20).max(4096) });

// The driver app tells the address of this phone at Google, so alerts come also when the app is closed.
export const POST = route({ perm: "trips.drive" }, async ({ req, user }) => {
  const { phoneId } = await body(req, Schema);
  if (!user.app) fail(400, "Only the driver app can do this.");
  // One phone, one driver: whoever used this phone before gets no alerts here any more.
  await db.$transaction([
    db.session.updateMany({ where: { pushId: phoneId, id: { not: user.sessionId } }, data: { pushId: null } }),
    db.session.updateMany({ where: { id: user.sessionId }, data: { pushId: phoneId } }),
  ]);
  return { ok: true };
});
