import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { checkPassword, hashPassword } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

const Schema = z.object({ current: z.string().min(1, "Type your password now."), password: z.string().min(6, "The new password must have at least 6 letters or numbers.").max(72, "The password is too long (72 letters max).") });

export const POST = route({}, async ({ req, user }) => {
  const { current, password } = await body(req, Schema);
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await checkPassword(current, u.passwordHash))) fail(400, "Your password now is wrong.");
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
  await logActivity({ user, action: "password.change", entity: "user", entityId: user.id, summary: "Changed own password" });
  return { ok: true };
});
