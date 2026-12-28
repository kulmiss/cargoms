import { z } from "zod";
import { route, body, fail, query } from "@/lib/api";
import { db } from "@/lib/db";
import { hashPassword, branchScope, canSeeBranch, can } from "@/lib/auth";
import { ONLINE_MINUTES } from "@/lib/device";
import { logActivity } from "@/lib/activity";
import { searchDigits } from "@/lib/phone";
import { checkWorker } from "@/modules/workers/service";
import { emailAddress } from "@/modules/email/rules";
import { emailAddressChanged } from "@/modules/email/alerts";
import { checkNewPassword } from "@/lib/password-rules";
import { lockMinutesLeft } from "@/lib/login-guard";
import { getSettings } from "@/lib/settings";

const userSelect = {
  id: true,
  name: true,
  phone: true,
  active: true,
  lockedAt: true,
  failedLogins: true,
  lastLoginAt: true,
  createdAt: true,
  role: { select: { id: true, name: true, key: true } },
  totpOnAt: true, // authenticator app is set up (the secret itself is never sent)
  branch: { select: { id: true, name: true, city: { select: { name: true } } } },
  _count: { select: { sessions: true } },
};

export const GET = route({ perm: "users.view" }, async ({ req, user }) => {
  const q = query(req);
  const search = q.get("q")?.trim();
  const users = await db.user.findMany({
    where: {
      // The branch filter is only for people who see all branches. Others always see only their branch.
      ...(user.allBranches && q.get("branchId") ? { branchId: q.get("branchId")! } : branchScope(user)),
      // A name search must not match every phone (an empty phone part matched all workers).
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              ...(searchDigits(search).length >= 3 ? [{ phone: { contains: searchDigits(search) } }] : []),
            ],
          }
        : {}),
      ...(user.isSuperAdmin ? {} : { role: { isSuperAdmin: false } }),
    },
    select: userSelect,
    orderBy: [{ active: "desc" }, { name: "asc" }],
    take: 500,
  });
  // A lock that is over (after the lock time in Settings) is not shown as locked.
  const {
    loginLimits: { lockMinutes },
  } = await getSettings();
  // Green dot "Online now": only for people who may see who is logged in.
  const online = new Set<string>();
  if (can(user, "users.online") && users.length) {
    const recent = await db.session.findMany({
      where: {
        userId: { in: users.map((u) => u.id) },
        lastSeenAt: { gte: new Date(Date.now() - ONLINE_MINUTES * 60_000) },
      },
      select: { userId: true },
      distinct: ["userId"],
    });
    for (const r of recent) online.add(r.userId);
  }
  return {
    users: users.map((u) => ({
      ...u,
      lockedAt: lockMinutesLeft(u.lockedAt, lockMinutes) ? u.lockedAt : null,
      ...(online.has(u.id) ? { online: true } : {}),
    })),
  };
});

const Schema = z.object({
  name: z.string().trim().min(2, "Please type the worker's name.").max(100, "The name is too long (100 letters max)."),
  phone: z.string().min(5, "Please type the phone number.").max(30),
  password: z
    .string()
    .min(6, "The password must have at least 6 letters or numbers.")
    .max(72, "The password is too long (72 letters max)."),
  roleId: z.string().min(1, "Please pick a role."),
  branchId: z.string().nullable().optional(),
  email: emailAddress.optional(),
});

export const POST = route({ perm: "users.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  const { phone, role } = await checkWorker(user, data);
  if (!canSeeBranch(user, data.branchId ?? null)) fail(403, "You can only add workers to your own branch.");
  if (await db.user.findUnique({ where: { phone: phone! } })) fail(400, "A worker with this phone already exists.");
  checkNewPassword(data.password, phone!);
  const u = await db.user.create({
    data: {
      name: data.name,
      phone: phone!,
      passwordHash: await hashPassword(data.password),
      roleId: data.roleId,
      branchId: role!.allBranches ? data.branchId || null : data.branchId!,
      email: data.email || null,
    },
    select: userSelect,
  });
  emailAddressChanged(u.id, null);
  await logActivity({
    user,
    action: "user.create",
    entity: "user",
    entityId: u.id,
    summary: `Added worker ${u.name} (${u.role.name})`,
    after: u,
    branchId: u.branch?.id ?? null,
  });
  return { user: u };
});
