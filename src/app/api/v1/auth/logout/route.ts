import { cookies } from "next/headers";
import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { SESSION_COOKIE, forgetSessions, getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const POST = route({ public: true }, async () => {
  const user = await getCurrentUser();
  if (user) {
    await db.session.delete({ where: { id: user.sessionId } }).catch(() => {});
    forgetSessions(user.id);
    await logActivity({ user, action: "logout", entity: "user", entityId: user.id, summary: "Logged out" });
  }
  (await cookies()).delete(SESSION_COOKIE);
  return { ok: true };
});
