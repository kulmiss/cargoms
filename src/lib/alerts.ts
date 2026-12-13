import { db } from "./db";
import type { CurrentUser } from "./auth";
import type { Prisma } from "@prisma/client";

type AlertInput = {
  type: string;
  title: string;
  body?: string;
  level?: "info" | "warn" | "danger";
  link?: string;
  branchId?: string | null; // null = owner level
  permission?: string; // only people with this permission see it
};

/** Make a bell alert. Never throws. */
export async function addAlert(a: AlertInput) {
  try {
    await db.alert.create({
      data: { type: a.type, title: a.title, body: a.body ?? "", level: a.level ?? "info", link: a.link, branchId: a.branchId ?? null, permission: a.permission ?? null },
    });
  } catch (e) {
    console.error("Alert failed", e);
  }
}

export function alertWhere(user: CurrentUser): Prisma.AlertWhereInput {
  const permOk: Prisma.AlertWhereInput = user.isSuperAdmin ? {} : { OR: [{ permission: null }, { permission: { in: user.permissions } }] };
  const scope: Prisma.AlertWhereInput = user.allBranches ? {} : { branchId: user.branchId ?? "__none__" };
  return { AND: [permOk, scope] };
}
