import { db } from "./db";
import type { CurrentUser } from "./auth";
import type { Prisma } from "@prisma/client";

/**
 * Use this as "permission" for an alert that only the super admin sees. It is not a real right: nobody can get it on
 * the Roles page, and the super admin sees every alert.
 */
export const SUPER_ADMIN_ONLY = "super_admin_only";

type AlertInput = {
  type: string;
  title: string;
  body?: string;
  level?: "info" | "warn" | "danger";
  link?: string;
  branchId?: string | null; // null = owner level
  permission?: string; // only people with this permission see it
  userId?: string; // only this person sees it (a driver)
  key?: string; // same key within `onceHours` = do not repeat
  onceHours?: number;
};

/** Make a bell alert. Never throws. Returns true when a new alert was made (false = a repeat, or an error). */
export async function addAlert(a: AlertInput): Promise<boolean> {
  try {
    if (
      a.key &&
      (await db.alert.findFirst({
        where: { key: a.key, createdAt: { gt: new Date(Date.now() - (a.onceHours ?? 24) * 36e5) } },
        select: { id: true },
      }))
    )
      return false;
    await db.alert.create({
      data: {
        type: a.type,
        title: a.title,
        body: a.body ?? "",
        level: a.level ?? "info",
        link: a.link,
        branchId: a.branchId ?? null,
        permission: a.permission ?? null,
        userId: a.userId ?? null,
        key: a.key ?? null,
      },
    });
    return true;
  } catch (e) {
    console.error("Alert failed", e);
    return false;
  }
}

export function alertWhere(user: CurrentUser): Prisma.AlertWhereInput {
  const permOk: Prisma.AlertWhereInput = user.isSuperAdmin
    ? {}
    : { OR: [{ permission: null }, { permission: { in: user.permissions } }] };
  const scope: Prisma.AlertWhereInput = user.allBranches ? {} : { branchId: user.branchId ?? "__none__" };
  // Late items, money that is not confirmed and damage from drivers: who sees all branches gets one alert for the whole company. The same
  // things again, one alert for each branch, only filled the bell.
  const once: Prisma.AlertWhereInput =
    user.allBranches && (user.isSuperAdmin || user.permissions.includes("watchdog.view"))
      ? { NOT: { type: { in: ["late", "money_open", "driver_damage"] }, branchId: { not: null } } }
      : {};
  // An alert for one person is seen by that person, and by nobody else.
  return { OR: [{ userId: user.id }, { AND: [{ userId: null }, permOk, scope, once] }] };
}
