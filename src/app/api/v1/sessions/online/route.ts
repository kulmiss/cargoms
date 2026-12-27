import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { branchScope, can } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { deviceName, isOnlineNow, isPhone, ONLINE_MINUTES } from "@/lib/device";
import { canActOn } from "@/modules/workers/service";

// Who is logged in now: one row for each device (login) that is still open.
export const GET = route({ perm: "users.online" }, async ({ user }) => {
  const { idleLogoutMinutes } = await getSettings();
  // A login that was not used for longer than the auto logout time is already closed. Do not show it.
  const since = idleLogoutMinutes > 0 ? new Date(Date.now() - idleLogoutMinutes * 60_000) : undefined;
  const sessions = await db.session.findMany({
    where: {
      // The driver app has no auto logout: a lost phone stays in the list, so it can be logged out.
      ...(since ? { OR: [{ lastSeenAt: { gte: since } }, { app: true }] } : {}),
      user: {
        active: true,
        ...branchScope(user),
        // Only the super admin sees the super admin.
        ...(user.isSuperAdmin ? {} : { role: { isSuperAdmin: false } }),
      },
    },
    select: {
      id: true,
      createdAt: true,
      lastSeenAt: true,
      userAgent: true,
      ip: true,
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          role: { select: { name: true, isSuperAdmin: true, allBranches: true, permissions: true } },
          branch: { select: { name: true, city: { select: { name: true } } } },
        },
      },
    },
    orderBy: { lastSeenAt: "desc" },
    take: 1000,
  });
  const now = Date.now();
  const canLogOut = (u: (typeof sessions)[number]["user"]) => can(user, "users.logoutAll") && canActOn(user, u.role);
  return {
    onlineMinutes: ONLINE_MINUTES,
    sessions: sessions.map((s) => ({
      id: s.id,
      loggedInAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      online: isOnlineNow(s.lastSeenAt, now),
      device: deviceName(s.userAgent),
      phone: isPhone(s.userAgent),
      ip: s.ip,
      me: s.id === user.sessionId,
      canLogOut: s.id !== user.sessionId && canLogOut(s.user),
      user: {
        id: s.user.id,
        name: s.user.name,
        phone: s.user.phone,
        role: s.user.role.name,
        branch: s.user.branch ? `${s.user.branch.name}, ${s.user.branch.city.name}` : null,
      },
    })),
  };
});
