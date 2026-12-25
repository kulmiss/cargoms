import { db } from "./db";
import type { CurrentUser } from "./auth";

type LogInput = {
  user?: Pick<CurrentUser, "id" | "name" | "branchId"> | null;
  action: string;
  entity?: string;
  entityId?: string;
  summary?: string;
  before?: unknown;
  after?: unknown;
  branchId?: string | null;
  ip?: string;
};

function clean(v: unknown) {
  if (v === undefined) return undefined;
  return JSON.parse(
    JSON.stringify(v, (k, val) =>
      ["passwordHash", "tokenHash", "totpSecret", "backupCodes"].includes(k)
        ? undefined
        : typeof val === "bigint"
          ? String(val)
          : val,
    ),
  );
}

/** Save one line in the Activity Log. Never throws. */
export async function logActivity(i: LogInput) {
  try {
    await db.activityLog.create({
      data: {
        userId: i.user?.id ?? null,
        userName: i.user?.name ?? "System",
        branchId: i.branchId !== undefined ? i.branchId : (i.user?.branchId ?? null),
        action: i.action,
        entity: i.entity ?? "",
        entityId: i.entityId ?? "",
        summary: i.summary ?? "",
        before: clean(i.before),
        after: clean(i.after),
        ip: i.ip ?? "",
      },
    });
  } catch (e) {
    console.error("Activity log failed", e);
  }
}

/** Only the fields that changed. */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const k of Object.keys(after)) {
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) {
      b[k] = before[k];
      a[k] = after[k];
    }
  }
  return { before: b, after: a, changed: Object.keys(a).length > 0 };
}
